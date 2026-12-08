"""
English dictionaries, step 1 of 2 (step 2: generateEnglishWords.cjs).

Every SCOWL word (english/american/british words, sizes 10-95; no proper
names, abbreviations nor contractions) of 4-9 lowercase letters a-z, as in
the Spanish lists, with its smallest SCOWL size and its wordfreq Zipf
frequency -> JSON { word: [size, zipf] }.

Needs SCOWL 2020.12.07 (http://wordlist.aspell.net, its final/ folder) and
`pip install wordfreq`:
  python3 src/scripts/englishWordsCollect.py <scowl>/final rows.json
"""
import json, os, re, sys
from wordfreq import zipf_frequency

final, out = sys.argv[1], sys.argv[2]
SIZES = [10, 20, 35, 40, 50, 55, 60, 70, 80, 95]
CATS = ["english-words", "american-words", "british-words"]
word_re = re.compile(r"^[a-z]{4,9}$")
level = {}
for cat in CATS:
    for size in SIZES:
        p = os.path.join(final, f"{cat}.{size}")
        if not os.path.exists(p):
            continue
        with open(p, encoding="latin-1") as f:
            for line in f:
                w = line.strip()
                if word_re.match(w) and w not in level:
                    level[w] = size
rows = {w: [lvl, zipf_frequency(w, "en")] for w, lvl in level.items()}
json.dump(rows, open(out, "w"))
print(len(rows))
