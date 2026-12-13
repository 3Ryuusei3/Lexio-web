"""
KIDS word lists (the FÁCIL / EASY difficulty): the most common words of the
Estándar / EASY lists that children know, without swear words. Only words the
game already has in easy.json / en-easy.json; nothing about boards changes.

  Spanish -> kids.json:
    - Estándar words with wordfreq Zipf >= MIN_ZIPF["es"];
    - plural / gender forms (gato -> gatos, gata) of those, if Estándar has them and
      they're used at all (Zipf > 0: avanzos, a verb form, isn't);
    - verb forms of common verbs (infinitive in the list with Zipf >= 3.5) in everyday
      tenses, if the form has Zipf >= VERB_FORM_ZIPF (votaba, besaba, comamos), and
      all their vosotros forms (coméis, comed, comisteis); no -se / -re subjunctives;
    - COMMON_ES: everyday words written text makes rare (chupete, farola, lasaña, pesto),
      picked by hand from the Estándar words just under the Zipf line, with their
      plural / gender forms too.
  English -> en-kids.json:
    - EASY words with Zipf >= MIN_ZIPF["en"];
    - forms (-s, -ed, -ing, -er, -est) of words in the list with Zipf >= 4, if the
      form has Zipf >= EN_FORM_ZIPF (rained, benches, cutest);
    - THEMES: everyday words children use (animals, food, toys…) that adult text
      makes rare (giraffe, lollipop), if EASY has them.

Spanish words are stored without accents, so each word takes the highest Zipf
among its accented spellings (cancion -> canción). Conjugations follow the same
rule: only the frequent ones (come, comían) pass, the rare tenses (comiere) don't.

BLOCK holds the swear words, the only words left out for what they mean: words
with a second, rude meaning (concha, zorra, pito) are fine.

Needs `pip install wordfreq`:
  python3 src/scripts/generateKidsWords.py
"""
import json, os
from wordfreq import zipf_frequency

DATA = os.path.join(os.path.dirname(__file__), "..", "data")
MIN_ZIPF = {"es": 3.0, "en": 3.5}
VERB_FORM_ZIPF = 2.5
EN_FORM_ZIPF = 3.25
TENSES = sorted(set("""
    o as a amos an es e emos en imos aba abas abamos aban ia ias iamos ian aste aron i iste
    io ieron are aras ara aremos aran ere eras era eremos eran ire iras ira iremos iran aria
    arias arian eria erias erian iria irias irian ado ada ados adas ido ida idos idas ando
    iendo
""".split()), key=len, reverse=True)
VOSOTROS = sorted(set("""
    ais eis ad ed id asteis isteis abais iais areis ereis ireis ariais eriais iriais
""".split()), key=len, reverse=True)
NOT_EVERYDAY = ("ase", "ases", "asen", "aseis", "iese", "iesen", "ieses", "ieseis", "aren", "ieren", "areis", "iereis")

BLOCK = {
    "es": """
        boluda boludo boludos caga cagada cagadas cagado cagan cagar cagas cago cagon cague
        caguen chota coña coñazo coño culo culos folla follar joda jodan jodas jode joden joder
        jodes jodida jodidas jodido jodidos jodio mamada mamadas mames mamon marica maricas
        ojete pajero pete pinche pinches polla pollas puta putas putea puto putos verga vergas
        jodia jodo coñas coños coñazos follo follas cagues cagados pajera pajeros boludas
    """,
    "en": """
        arse crap damn retarded
    """,
}

COMMON_ES = """
    abeto abetos acelga ajos alubias anchoas arañar arañazos azafata azafatas babosa babosas
    bebemos bebi bichito boina boinas boli bordar brinca brinco brincos burlon canicas chillar
    chillido chillidos chuche chuches chupete churro colmillo comere crepes cubito cubitos
    cucurucho enfade enfades erizo erizos farola farolas flequillo fregar frotar gacela gaita
    gaitas galgo galgos gnomo gnomos golosa goloso gorrion gotera goteras gruñido gruñidos
    hiena hienas higo hucha jarron jugare jugueton lasaña lombriz manita maracas mazapan miau
    mimar mocoso mocosos monito morsa mordi muerdo nadaba nadan nutria nutrias ojito ovalo
    ovillo papagayo papilla payasada payasadas pellizco pesebre pipi piraña pirañas pitido
    pollito pollitos pomelo pompa pompas poni pupa pupitre puzle rascar roncar rugido rugir
    saxo seta silba silbido silbidos tacita tetera tiritas tocayo toldo torito toser trepa
    trillizos trote tutu urraca yaya yayo yeti zigzag zumba mellizo
    alfil altillo asar atasco atascos bachata barman beige berro bistec bisturi blazer calco
    candil caoba cecina chal chelo chupito chupitos claxon codazo coñac cuajada curcuma cutis
    divan ebano enebro felpudo fideo fogon fucsia gafa garrafa grapa guinda haba hebra helecho
    hinojo hollin jaqueca juerga lija lirio malva mechon mimbre moqueta oboe ojal pajar
    palmada peto ponche poquer porron quiche rodaja rombo rulo sarna seto sifon tabique tila
    tilo tonel trufa verdor yunque zarza
    acelgas acuoso acuosa achicar adular afilar afinar agachar agobios agrios airbag ajillo
    alioli alpaca alpacas alud amargar amarrar amasar amorio amorios andanzas anfibio anfibios
    angina anginas apatico apatica apañar arar arañazo arete aretes argot arrugar ascuas atonito
    atonita atril aullar avido avidez azotar baboso babosos bailon bajamar batata batatas baya
    bayeta bebedor bedel berros besugo betun biceps bichitos bidon biombo bigotudo birria bobada
    bobadas bocazas bofeton boquete borrosos botijo bozal brazada brebaje breva brevas brocha
    brochas buche bufet bulos burdos cabizbajo cacatua cachete cachetes calzar canica canosa
    canoso capon caqui cascar cauto cayena cebar cegar ceñir chacal chichon chiquitin chirrido
    chopo chungo chunga chupetes cicuta ciclope cigala cincel cipres cirio clavel cobaya codazos
    cofia cogote colico corcel crepe crujir crupier cuajar cubiculo cuchitril cursor currar
    currito danzar datil dedal dedillo dejadez delgadez derretir diurno diurna divisor domar
    dorar duchar dulzor duna empeine encia encias endeble eneldo esbeltez esquela estor exhausto
    exhausta exprimir fabada faldon fardos febril ficus fiebres flecos flema flemas flexo flipar
    fofo fofa fogones fogoso follon fondue frac frutal fruncir frustrar furtivo fusta gajo gajos
    gamuza gandul garrafas gatear geologo gemir gentio gloton gluteo golosos gotero gozoso gruñir
    guarro guasa guateque guiri guiris gustazo gustoso habanos hachazo halagar harapos hartar
    helechos herrumbre hexagono hilar hinchar hipico hogaza hojear hoyuelo hurtar iglu ilegible
    ileso ilesa impago inclinar inflar ingle inculto insomne insulso izar jadear jaquecas jarana
    jauria jerseis jolgorio jovial jubilar juergas juglar juncos labrar lanudo lapsus legumbre
    lelo lechon liana lijar limar lirios lobezno lubina lumbre macaco madeja magro mandon manazas
    maniqui manojo mantis maraca marimba maruja mastin mecer melliza meson mimica mimosa mimoso
    minino miope miron mocosa mohoso mojito mojitos molinillo mollejas mondongo mopa mordaz mosto
    mulato mulata multar mutismo nacar naipe naranjal nevar nitido nitida niñato novillo nublar
    nuboso nudillo nudillos oblea oblicuos obtuso ocioso ocre ocres onza ostra otitis otoñal
    ovillos ovino oxidar pagoda pajizo palpar panzon papagayos pargo patraña pecoso pedigri pegote
    peleon penique pepitos peral percebe percebes pesto petate pezuña picor picudo pigmeo pinchos
    pinguino pinguinos piojoso pitar pitillo piton piñon pliegue podar polea pomelos pomez pompon
    pomposo poroso puerro puerros pulcro pupitres puzles quejica quejoso rabiar rajar rallar ramen
    rapar rapear raptar rasgar raspar rayar regata regaños releer reuma reñir riada ribete ricura
    rizar rociar rocoso roedor roer rombos rondar roquero roscon rozar rubor rucula rugoso rulos
    sagaz sarro saten saxofon sebo sedoso segar seismo sepia sesudo sillin sobaco sopapo soplon
    sosiego sosos susurrar tacaño tacitas tamiz tapujos tatuar tebeo tebeos tejon telar tembleque
    tenaza tenazas tendon teñir tiesto tiestos tieso tiovivo tipazo tirria tiña tocon toldos topar
    trotar tucan tufo tute ubre untar urracas usurero vado vaiven vater veleta verdoso vermu viruta
    virutas viscoso vistoso voraz velcro wasabi yelmo zancada zancos zancudo zangano zarpazo zarzal
    zuecos zurron ñoqui ñoño
"""

THEMES = """
    ant ants bear bears bee bees bird birds bunny bunnies butterfly camel camels cat cats
    chick chicks cow cows crab crabs crocodile deer dino dinosaur dog dogs dolphin dolphins
    donkey duck ducks duckling eagle elephant fish fox frog frogs giraffe goat goose gorilla
    hamster hedgehog hen hens hippo horse horses kangaroo kitten kittens koala ladybug lamb
    lion lions lizard llama monkey monkeys moose mouse octopus ostrich otter owl owls panda
    parrot peacock penguin penguins pig pigs piglet pony ponies puppy puppies rabbit rabbits
    raccoon seal seals shark sharks sheep snail snails snake spider squirrel swan tiger tigers
    toad turtle turtles unicorn whale whales wolf worm worms zebra zebras
    apple apples banana bananas berry berries biscuit bread butter cake cakes candy carrot
    carrots cereal cheese cherry cherries chips chocolate cookie cookies corn cupcake egg eggs
    grape grapes honey jam jelly juice lemon lemons lollipop mango melon milk muffin noodles
    orange oranges pancake pancakes pasta peach pear pears peas pizza popcorn potato pudding
    pumpkin salad sandwich sausage soup sugar sweets toast tomato waffle waffles yogurt
    ball balls balloon balloons blocks crayon crayons doll dolls drum game games kite kites
    puzzle puzzles robot robots rocket scooter slide swing teddy toy toys train trains truck
    trucks marbles bubbles
    school teacher pencil pencils paper book books desk chair glue paint brush ruler eraser
    scissors lesson letters numbers class friend friends
    arm arms ear ears eye eyes face feet finger fingers foot hair hand hands head knee leg
    legs mouth nose teeth toe toes tooth tummy belly
    bath bathroom bed bedroom blanket chair door garden house kitchen lamp pillow room sofa
    table window clock cup plate spoon fork bowl towel
    sun moon star stars cloud clouds rain rainbow snow wind tree trees flower flowers grass
    leaf leaves river sea beach sand rock rocks hill forest
    red blue green yellow orange purple pink brown black white grey gray
    shirt shoes socks hat coat dress boots pajamas sneaker sneakers jacket gloves scarf
    mommy daddy mummy grandma grandpa sister brother baby family
    happy sad funny silly brave kind cute little big small tall short fast slow hot cold
    jump run play sing dance draw read write swim climb hug smile laugh sleep
    birthday party gift present picnic park zoo farm castle princess prince pirate dragon
    fairy magic wizard monster ghost
"""

ACCENTS = {"a": "á", "e": "é", "i": "í", "o": "ó", "u": "ú"}


def load(name):
    d = json.load(open(os.path.join(DATA, name)))
    return d if isinstance(d, list) else d["words"]


def zipf_es(word):
    best = zipf_frequency(word, "es")
    for i, c in enumerate(word):
        if c in ACCENTS:
            best = max(best, zipf_frequency(word[:i] + ACCENTS[c] + word[i + 1:], "es"))
    return best


def relatives(w):
    """Singular and other gender of a Spanish noun / adjective."""
    out = []
    if w.endswith("s"):
        out.append(w[:-1])
    if w.endswith("es"):
        out.append(w[:-2])
    if w.endswith("ces"):
        out.append(w[:-3] + "z")
    for a, b in (("os", "as"), ("as", "os"), ("o", "a"), ("a", "o")):
        if w.endswith(a):
            out.append(w[: -len(a)] + b)
    return out


def stems(stem):
    """The stem plus its spelling changes (busqu-e -> busc-ar, empiec-e -> empez-ar)."""
    out = {stem}
    for a, b in (("qu", "c"), ("gu", "g"), ("zc", "c"), ("c", "z"), ("j", "g")):
        if stem.endswith(a):
            out.add(stem[: -len(a)] + b)
    return out


def is_verb_form_of(w, verbs, endings):
    if w.endswith(NOT_EVERYDAY):
        return False
    for t in endings:
        if w.endswith(t) and len(w) - len(t) >= 2:
            for s in stems(w[: -len(t)]):
                if any(s + e in verbs for e in ("ar", "er", "ir")):
                    return True
    return False


def en_bases(w):
    """Possible base words of an English inflected form."""
    out = []
    if w.endswith("s"):
        out.append(w[:-1])
    if w.endswith("es"):
        out.append(w[:-2])
    if w.endswith("ies"):
        out.append(w[:-3] + "y")
    for e in ("ed", "ing", "er", "est"):
        if w.endswith(e):
            s = w[: -len(e)]
            out += [s, s + "e"]
            if len(s) > 1 and s[-1] == s[-2]:
                out.append(s[:-1])
            if s.endswith("i"):
                out.append(s[:-1] + "y")
    if w.endswith("d"):
        out.append(w[:-1])
    return out


def save(name, words):
    with open(os.path.join(DATA, name), "w") as f:
        json.dump({"words": words}, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(name, len(words))


# Spanish
block = set(BLOCK["es"].split())
easy = load("easy.json")
common = [w for w in easy if w not in block and zipf_es(w) >= MIN_ZIPF["es"]]
easy_set = set(easy)
extra = [w for w in dict.fromkeys(COMMON_ES.split()) if w in easy_set and w not in block]
common_set = set(common) | set(extra)
family = [
    w for w in easy
    if w not in common_set and any(r in common_set for r in relatives(w)) and zipf_es(w) > 0
]
verbs = {w for w in common_set if zipf_es(w) >= 3.5 and w not in block}
forms = [
    w for w in easy
    if w not in common_set and zipf_es(w) >= VERB_FORM_ZIPF and is_verb_form_of(w, verbs, TENSES)
]
# vosotros forms are rare in writing (only Spain uses them): any of a common verb
forms += [w for w in easy if w not in common_set and is_verb_form_of(w, verbs, VOSOTROS)]
save("kids.json", list(dict.fromkeys(w for w in common + family + forms + extra if w not in block)))

# English
block = set(BLOCK["en"].split())
en_easy = load("en-easy.json")
common = [w for w in en_easy if zipf_frequency(w, "en") >= MIN_ZIPF["en"]]
common_set = set(common)
strong = {w for w in common_set if zipf_frequency(w, "en") >= 4}
common += [
    w for w in en_easy
    if w not in common_set and zipf_frequency(w, "en") >= EN_FORM_ZIPF
    and any(b in strong for b in en_bases(w))
]
common_set = set(common)
en_set = set(en_easy)
common += [w for w in dict.fromkeys(THEMES.split()) if w in en_set and w not in common_set]
save("en-kids.json", [w for w in common if w not in block])
