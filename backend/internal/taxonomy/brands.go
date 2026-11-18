package taxonomy

import "github.com/smartlife-lab/mimi/backend/internal/domain"

// brandNames là brand dictionary (7.1 mục 4): cách viết chính thức của brand, ưu tiên hơn
// quy tắc "viết hoa chữ cái đầu field". Tra theo chuỗi đã bỏ dấu, bỏ khoảng trắng và dấu
// câu, nên "COCA COLA", "coca-cola", "CocaCola" đều ra "Coca-Cola".
var brandNames = []string{
	"Vinamilk", "TH true MILK", "Dalat Milk", "Fami", "Ensure", "Anlene", "Abbott", "Nestlé", "Milo", "Nutifood",
	"Lavie", "Aquafina", "Coca-Cola", "Pepsi", "7Up", "Twister", "Sting", "Red Bull", "Number 1",
	"Simply", "Neptune", "Tường An", "Nam Ngư", "Chin-su", "Maggi", "Knorr", "Ajinomoto", "Cholimex",
	"Meizan", "Quaker", "Biên Hòa", "CP", "Ba Huân", "Hảo Hảo", "Omachi", "Vifon", "Acecook", "Gấu Đỏ",
	"Safoco", "Vissan", "Đức Việt", "Romano", "Clear", "Clear Men", "Sunsilk", "Dove", "Lifebuoy", "Head & Shoulders",
	"Pantene", "TRESemmé", "Listerine", "P/S", "Colgate", "Close-Up", "Sensodyne", "Oral-B",
	"Ariel", "OMO", "Tide", "Attack", "Comfort", "Downy", "Surf", "Sunlight", "Vim", "Gift", "Mỹ Hảo",
	"Pulppy", "Bless You", "Kleenex", "Scotch-Brite", "Bioderma", "Cetaphil", "Klairs", "The Ordinary",
	"La Roche-Posay", "CeraVe", "Nivea", "Anessa", "Vaseline", "Mediheal", "L'Oréal", "Garnier", "Hada Labo",
	"Bobby", "Huggies", "Merries", "Pampers", "Moony", "Finish", "Energizer", "Panasonic", "Blackmores",
	"Kotex", "Diana", "Durex", "WinMart", "Co.opmart", "Bách Hóa Xanh", "AEON", "Lotte Mart", "GO!", "MM Mega Market",
	"Orion", "Oreo", "Kinh Đô", "Lay's", "Pringles", "KitKat", "Ferrero Rocher", "Trung Nguyên", "G7", "Nescafé",
	"Highlands Coffee", "Lipton", "Cozy", "Dilmah", "ST25",
	// Bản 1.3 (14/11): thương hiệu phổ biến ở siêu thị, nhà thuốc Mỹ.
	"Kraft", "Heinz", "Kellogg's", "General Mills", "Cheerios", "Post", "Nature Valley", "KIND", "Clif", "Quest",
	"Kirkland Signature", "Great Value", "Good & Gather", "Up & Up", "365 by Whole Foods Market", "Trader Joe's", "Kroger", "Signature Select", "Market Pantry", "Member's Mark",
	"Campbell's", "Progresso", "Del Monte", "Green Giant", "Birds Eye", "Bush's", "StarKist", "Chicken of the Sea", "Hormel", "SPAM",
	"Oscar Mayer", "Hillshire Farm", "Ball Park", "Tyson", "Perdue", "Johnsonville", "Jimmy Dean", "Smithfield", "Boar's Head", "Applegate",
	"DiGiorno", "Totino's", "Stouffer's", "Lean Cuisine", "Marie Callender's", "Hot Pockets", "Eggo", "Ore-Ida", "Ben & Jerry's", "Häagen-Dazs",
	"Breyers", "Blue Bell", "Tillamook", "Cabot", "Philadelphia", "Sargento", "Chobani", "Yoplait", "Dannon", "Oikos",
	"Fairlife", "Horizon Organic", "Silk", "Oatly", "Califia Farms", "Coffee mate", "International Delight", "Land O'Lakes", "Daisy", "Organic Valley",
	"Jif", "Skippy", "Smucker's", "Nutella", "Aunt Jemima", "Pearl Milling Company", "Bisquick", "Betty Crocker", "Pillsbury", "Duncan Hines",
	"Gold Medal", "King Arthur", "Domino", "C&H", "McCormick", "French's", "Hidden Valley", "Frank's RedHot", "Tabasco", "Sriracha",
	"Hellmann's", "Best Foods", "Ragu", "Prego", "Barilla", "Rao's", "Kraft Mac & Cheese", "Uncle Ben's", "Ben's Original", "Rice-A-Roni",
	"Goya", "Old El Paso", "Mission", "Tostitos", "Doritos", "Cheetos", "Fritos", "Ruffles", "SunChips", "Goldfish",
	"Cheez-It", "Ritz", "Triscuit", "Wheat Thins", "Chips Ahoy!", "Nabisco", "Keebler", "Pepperidge Farm", "Little Debbie", "Hostess",
	"Nature's Own", "Sara Lee", "Dave's Killer Bread", "Thomas'", "Wonder", "Hershey's", "Reese's", "M&M's", "Snickers", "Skittles",
	"Starburst", "Twizzlers", "Welch's", "Planters", "Blue Diamond", "Wonderful", "Jack Link's", "Orville Redenbacher's", "Pop Secret", "SkinnyPop",
	"Gatorade", "Powerade", "BodyArmor", "Propel", "LaCroix", "Bubly", "Topo Chico", "Poland Spring", "Dasani", "Smartwater",
	"Tropicana", "Minute Maid", "Simply Orange", "Ocean Spray", "Mott's", "V8", "Arizona", "Snapple", "Pure Leaf", "Monster",
	"Celsius", "Starbucks", "Dunkin'", "Folgers", "Maxwell House", "Keurig", "Green Mountain", "Peet's", "Bigelow", "Celestial Seasonings",
	"Budweiser", "Bud Light", "Coors Light", "Miller Lite", "Michelob Ultra", "Modelo", "Corona", "White Claw", "Truly", "Barefoot",
	"Bounty", "Charmin", "Cottonelle", "Angel Soft", "Scott", "Quilted Northern", "Puffs", "Glad", "Hefty", "Ziploc",
	"Reynolds", "Solo", "Dixie", "Lysol", "Clorox", "Mr. Clean", "Windex", "Pine-Sol", "Febreze", "Glade",
	"Dawn", "Palmolive", "Cascade", "Seventh Generation", "Method", "Mrs. Meyer's", "Swiffer", "Gain", "Persil", "Arm & Hammer",
	"All", "OxiClean", "Shout", "Bounce", "Snuggle", "Purex", "Crest", "Aquafresh", "Gillette", "Schick",
	"Venus", "Old Spice", "Degree", "Secret", "Axe", "Native", "Irish Spring", "Olay", "Neutrogena", "Aveeno",
	"Jergens", "Eucerin", "Lubriderm", "Gold Bond", "Burt's Bees", "ChapStick", "Carmex", "Banana Boat", "Coppertone", "Maybelline",
	"Revlon", "CoverGirl", "e.l.f.", "NYX", "Suave", "Herbal Essences", "OGX", "Aussie", "Garnier Fructis", "Batiste",
	"Johnson's", "Aquaphor", "Desitin", "Similac", "Enfamil", "Gerber", "Happy Baby", "Luvs", "Hello Bello", "WaterWipes",
	"Always", "Tampax", "U by Kotex", "Playtex", "Trojan", "Tylenol", "Advil", "Motrin", "Aleve", "Bayer",
	"Excedrin", "NyQuil", "DayQuil", "Vicks", "Mucinex", "Robitussin", "Theraflu", "Halls", "Claritin", "Zyrtec",
	"Allegra", "Benadryl", "Flonase", "Tums", "Pepto-Bismol", "Imodium", "Prilosec", "Pepcid", "MiraLAX", "Dulcolax",
	"Band-Aid", "Neosporin", "Cortizone-10", "Visine", "ZzzQuil", "Nature Made", "Centrum", "One A Day", "Vitafusion", "Olly",
	"Optimum Nutrition", "Premier Protein", "Orgain", "Ensure Plus", "Purina", "Pedigree", "Blue Buffalo", "Hill's Science Diet", "Iams", "Meow Mix",
	"Friskies", "Fancy Feast", "Tidy Cats", "Fresh Step", "Milk-Bone", "Greenies", "Frontline", "Duracell", "GE", "Philips",
	"Brita", "PUR", "Scotch", "Duck", "OFF!", "Raid", "Glade PlugIns", "Rubbermaid", "Pyrex", "Bic",
	// Theo file danh mục 2.000 sản phẩm (14/11).
	"Align", "Amazon Basics", "Bags on Board", "Bob's Red Mill", "Brawny", "Bumble Bee", "Caltrate", "Carlson", "Citracal", "Culturelle",
	"De Cecco", "Doctor's Best", "Earth Rated", "GUM", "Garden of Life", "Glide", "Good Molecules", "Goodnites", "Hartz", "Honest",
	"It's a 10", "Kandoo", "L'Oréal Paris", "Mielle", "Moroccanoil", "NOW", "Nature's Bounty", "Naturium", "Nizoral", "Nordic Naturals",
	"Not Your Mother's", "Paula's Choice", "Philips Sonicare", "Pull-Ups", "Purina Friskies", "Purina ONE", "Purina Pro Plan", "Redken", "Renew Life", "Resolve",
	"Royal Canin", "Selsun Blue", "SheaMoisture", "Sheba", "Solgar", "TePe", "Temptations", "The Honest Company", "The INKEY List", "Timeless",
	"Vichy", "Waterpik",
}

var brandByKey = func() map[string]string {
	m := make(map[string]string, len(brandNames))
	for _, b := range brandNames {
		m[brandKey(b)] = b
	}
	return m
}()

func brandKey(s string) string {
	var out []rune
	for _, r := range domain.NormalizeVi(s) {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			out = append(out, r)
		}
	}
	return string(out)
}

// Brand trả cách viết chuẩn nếu brand có trong dictionary; dùng làm domain.BrandLookup.
func Brand(name string) (string, bool) {
	b, ok := brandByKey[brandKey(name)]
	return b, ok
}
