"""Tạo src/food/dishRecipes.json từ fndds-displayName-30-11.xlsx (project files, dish-list).
Một dòng mỗi tên món (Món ăn? = Có), ưu tiên dòng không có detailDescription (NFS).
Bỏ dòng có brand (tên thương hiệu như Big Mac, Whopper) và tên có dấu ':'.
Chạy: python3 -I scripts/gen-dish-recipes.py <fndds-displayName.xlsx> src/food/dishRecipes.json"""
import openpyxl, json, re, sys, collections
src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src, read_only=True)
rows = list(wb['displayName'].iter_rows(values_only=True))[1:]
by = collections.OrderedDict()
for r in rows:
    if r[7] != 'Có' or r[3]: continue
    name = (r[8] or r[1] or '').strip()
    vis = r[10]
    if not name or not vis or ':' in name: continue
    k = name.lower()
    prev = by.get(k)
    if prev is None or (prev[0] and not r[2]):  # prefer the NFS row (no detailDescription)
        by[k] = (r[2], name, vis)
dishes = []
for _, name, vis in by.values():
    ing = []
    for part in vis.split(' · '):
        m = re.match(r'^(.*?)\s+(\d+(?:\.\d+)?)%$', part.strip())
        if m: ing.append([m.group(1), round(float(m.group(2)))])
    if ing: dishes.append([name] + [x for p in ing for x in p])
json.dump(dishes, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
vocab = collections.Counter(d[i] for d in dishes for i in range(1, len(d), 2))
print(len(dishes), 'dishes', len(vocab), 'ingredients')
print(vocab.most_common())
