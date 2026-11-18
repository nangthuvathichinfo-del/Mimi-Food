package gemini

import (
	"errors"
	"strings"
	"testing"

	"google.golang.org/genai"

	"github.com/smartlife-lab/mimi/backend/internal/receipt"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// Vertex AI trả 400 khi enum có chuỗi rỗng; lỗi đó từng hiện thành "chụp lại rõ hơn".
func TestSchemaEnumsHaveNoEmptyValue(t *testing.T) {
	r := &Reader{taxonomy: []string{"thuc-pham", "do-uong"}, groups: []string{"sua"}}
	var walk func(path string, s *genai.Schema)
	walk = func(path string, s *genai.Schema) {
		if s == nil {
			return
		}
		for _, v := range s.Enum {
			if v == "" {
				t.Errorf("%s: enum has empty value", path)
			}
		}
		for k, p := range s.Properties {
			walk(path+"."+k, p)
		}
		walk(path+"[]", s.Items)
	}
	walk("$", r.schema())
}

func TestClassify(t *testing.T) {
	cases := []struct {
		code int
		want error
	}{
		{400, receipt.ErrAIRejected},
		{403, receipt.ErrAIRejected},
		{404, receipt.ErrAIRejected},
		{429, receipt.ErrTransient},
		{503, receipt.ErrTransient},
	}
	for _, c := range cases {
		err := classify(genai.APIError{Code: c.code, Message: "x"})
		if !errors.Is(err, c.want) || errors.Is(err, receipt.ErrUnreadable) {
			t.Errorf("%d: got %v", c.code, err)
		}
	}
}

// Lỗi 14/11: enum 863 nhóm làm Vertex AI trả 400 cho mọi lần quét bill. Không enum nào được lớn.
func TestSchemaHasNoHugeEnum(t *testing.T) {
	r := &Reader{taxonomy: []string{"thuc-pham", "do-uong"}, groups: taxonomy.Keys()}
	var walk func(path string, s *genai.Schema)
	walk = func(path string, s *genai.Schema) {
		if s == nil {
			return
		}
		if len(s.Enum) > 100 {
			t.Errorf("%s: enum has %d values", path, len(s.Enum))
		}
		for k, p := range s.Properties {
			walk(path+"."+k, p)
		}
		walk(path+"[]", s.Items)
	}
	walk("$", r.schema())
	gl := r.groupList()
	for _, want := range []string{"giay-ve-sinh: Toilet paper\n", "scent-booster: Scent booster\n", "khac: none of the above\n"} {
		if !strings.Contains(gl, want) {
			t.Errorf("group list missing %q", want)
		}
	}
}
