package nutrition

import (
	"math"
	"sort"
	"strings"
)

// CalculationVersion is bumped when the calculation changes, so Food History records can trace which method was used.
const CalculationVersion = "nutrition-calc/1"

// Disclaimer shown under the result (S05 design).
const Disclaimer = "Estimated from ingredients and USDA FoodData Central; amounts may differ from actual meal."

// Line is one confirmed ingredient: the grams the user entered and the FDC data per 100 g.
type Line struct {
	Name    string  `json:"name"`
	Grams   float64 `json:"grams"`
	FDCID   int64   `json:"fdc_id,omitempty"`
	Per100g Per100g `json:"per_100g,omitempty"`
}

// LineResult is the nutrition of one ingredient for its grams.
type LineResult struct {
	Name        string  `json:"name"`
	Grams       float64 `json:"grams"`
	FDCID       int64   `json:"fdc_id,omitempty"`
	Nutrients   Per100g `json:"nutrients"`
	Missing     []Key   `json:"missing"`
	MatchStatus string  `json:"match_status"` // matched | unmatched
}

// Result: totals for the whole meal and per serving. Totals only add real values; Incomplete lists
// each nutrient where at least one ingredient has no data (that total is a lower bound, not a full number).
type Result struct {
	Lines              []LineResult `json:"lines"`
	Servings           float64      `json:"servings"`
	Totals             Per100g      `json:"totals"`
	PerServing         Per100g      `json:"per_serving"`
	Incomplete         []Key        `json:"incomplete"`
	CalculationVersion string       `json:"calculation_version"`
	Disclaimer         string       `json:"disclaimer"`
}

// Calculate: N = Σ grams/100 × N_per100g. Ingredients without FDC data are skipped and marked "unmatched".
func Calculate(lines []Line, servings float64) Result {
	if servings <= 0 || math.IsNaN(servings) || math.IsInf(servings, 0) {
		servings = 1
	}
	res := Result{Lines: make([]LineResult, 0, len(lines)), Servings: servings, Totals: Per100g{}, PerServing: Per100g{},
		Incomplete: []Key{}, CalculationVersion: CalculationVersion, Disclaimer: Disclaimer}
	incomplete := map[Key]bool{}
	seen := map[Key]bool{}
	for _, l := range lines {
		g := l.Grams
		if g < 0 || math.IsNaN(g) || math.IsInf(g, 0) {
			g = 0
		}
		lr := LineResult{Name: l.Name, Grams: g, FDCID: l.FDCID, Nutrients: Per100g{}, Missing: []Key{}, MatchStatus: "matched"}
		if l.FDCID == 0 || l.Per100g == nil {
			lr.MatchStatus = "unmatched"
		}
		for _, k := range Keys {
			v, ok := l.Per100g[k]
			if !ok || lr.MatchStatus == "unmatched" {
				lr.Missing = append(lr.Missing, k)
				incomplete[k] = true
				continue
			}
			n := g / 100 * v
			lr.Nutrients[k] = round1(n)
			res.Totals[k] += n
			seen[k] = true
		}
		res.Lines = append(res.Lines, lr)
	}
	for _, k := range Keys {
		if !seen[k] {
			delete(res.Totals, k) // no ingredient has data: leave it missing, never write 0
			continue
		}
		res.PerServing[k] = round1(res.Totals[k] / servings)
		res.Totals[k] = round1(res.Totals[k])
	}
	for _, k := range Keys {
		if incomplete[k] {
			res.Incomplete = append(res.Incomplete, k)
		}
	}
	return res
}

func round1(x float64) float64 { return math.Round(x*10) / 10 }

// ---------------- Ranking search results ----------------

var dataTypeScore = map[string]int{"Foundation": 30, "SR Legacy": 25, "Survey (FNDDS)": 15, "Branded": 0}

// Rank orders candidates: trusted data type, keyword match, raw/cooked match, all 4 nutrients present.
// Stable order so it is testable; no candidate is removed (the user can still choose any).
func Rank(cs []Candidate, query, prep string) []Candidate {
	qWords := words(query)
	prep = strings.ToLower(strings.TrimSpace(prep))
	for i := range cs {
		c := &cs[i]
		d := strings.ToLower(c.Description)
		dWords := words(d)
		s := dataTypeScore[c.DataType]
		hit := 0
		for w := range qWords {
			if dWords[w] {
				hit++
			}
		}
		if len(qWords) > 0 {
			s += 30 * hit / len(qWords)
		}
		cooked := containsAny(d, "cooked", "boiled", "roasted", "grilled", "fried", "baked", "broiled", "steamed", "scrambled", "poached", "toasted")
		raw := strings.Contains(d, "raw")
		switch prep {
		case "cooked":
			if cooked {
				s += 15
			} else if raw {
				s -= 15
			}
		case "raw":
			if raw {
				s += 15
			} else if cooked {
				s -= 15
			}
		}
		// The first part of the name (before the first comma) is "what it is": "Rice, white, cooked" matches "rice";
		// "Dirty rice" or "Chicken roll" add other words to the first part, so they are different dishes and lose points.
		head := words(strings.SplitN(d, ",", 2)[0])
		extra := 0
		for w := range head {
			if !qWords[w] {
				extra++
			}
		}
		if extra > 3 {
			extra = 3
		}
		s -= 6 * extra
		// Processed foods ("corned beef", "frosted", "canned") are only chosen when the user says so explicitly.
		for _, w := range processedWords {
			if strings.Contains(d, w) && !strings.Contains(strings.ToLower(query), w) {
				s -= 8
			}
		}
		s -= 5 * len(c.Missing)
		c.Score = s
	}
	sort.SliceStable(cs, func(i, j int) bool { return cs[i].Score > cs[j].Score })
	return cs
}

var processedWords = []string{"cured", "corned", "canned", "frosted", "sweetened", "candied", "breaded", "dehydrated", "powder", "baby food", "babyfood", "toddler", "infant", "imitation", "frozen dinner"}

func words(s string) map[string]bool {
	out := map[string]bool{}
	for _, w := range strings.FieldsFunc(strings.ToLower(s), func(r rune) bool { return !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9') }) {
		if len(w) > 1 {
			out[strings.TrimSuffix(w, "s")] = true
		}
	}
	return out
}

func containsAny(s string, subs ...string) bool {
	for _, x := range subs {
		if strings.Contains(s, x) {
			return true
		}
	}
	return false
}
