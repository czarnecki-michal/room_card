// The shop behind the shopping card: shelves in the order one walks through a shop, and what stands on them.
// (Also the words of a list: how many, what it is, what to suggest.)
// A product: name | picture (an emoji, drawn from dist/shop-icons.webp) | word stems it is recognised by, without
// Polish letters; a stem ending in $ must be the whole word. The first word
// that says something decides („sok pomarańczowy” is a juice); of the stems that start there, the longest.
export const SHELVES = [
  { id: 'warzywa', name: 'Warzywa', short: 'Warzywa', color: 'green', icon: '🥦', items: `
    Pomidory|🍅|pomidor;Pomidorki koktajlowe|🍅+🍒|pomidorki,pomidory kokt,koktajlow;Ogórki|🥒|ogork;Papryka|🫑|papryk;Cebula|🧅|cebul;Cebula czerwona|🧅+🔴|cebula czerw,czerwona cebul;Czosnek|🧄|czosn;Ziemniaki|🥔|ziemniak,kartofl;
    Marchew|🥕|march;Sałata|🥬|salat;Rukola|🥗|rukol,roszponk,mix salat;Szpinak|🥬+🍃|szpinak;Kapusta|🥬+⚪|kapust;Kapusta pekińska|🥬+🥢|kapusta pek,pekinsk;Brokuł|🥦|brokul;Kalafior|🥦+⚪|kalafior;Cukinia|🥒+🟢|cukin;Bakłażan|🍆|baklazan;
    Pieczarki|🍄|pieczar,boczniak;Grzyby leśne|🍄+🌲|grzyb,kurki$,borowik;Kukurydza|🌽|kukurydz;Awokado|🥑|awokad,avocad;Papryczka chili|🌶️|papryczk,chili$,chilli$;Bataty|🍠|batat;Buraki|🍠+🔴|burak,buracz,botwin;Dynia|🎃|dyni;Groszek|🫛|grosz;Fasolka szparagowa|🫛+🟢|fasolka szpar,fasolk;
    Por|🧅+🟢|por$,pory$,pora$;Seler|🥬+🟢|seler;Pietruszka korzeń|🥕+⚪|pietruszk;Rzodkiewka|🌱+🔴|rzodkiew;Szparagi|🌱|szparag;Kalarepa|🥬+🔵|kalarep;Brukselka|🥬+🟤|bruksel;Jarmuż|🌿+🥬|jarmuz;Włoszczyzna|🥕+🥬|wloszczyzn;Kiełki|🌱+🥗|kielk;
    Natka pietruszki|🌿|natk,pietruszka nat;Koperek|🌿+🟢|koper;Bazylia|🪴|bazyli;Szczypiorek|🌾+🟢|szczypior;Kolendra|🌿+🌶️|kolendr;Mięta|🍃|miet;Rozmaryn|🌿+🔵|rozmaryn,tymian;Imbir|🫚|imbir` },
  { id: 'owoce', name: 'Owoce', short: 'Owoce', color: 'pink', icon: '🍓', items: `
    Jabłka|🍎|jabl;Banany|🍌|banan;Cytryny|🍋|cytryn;Limonki|🍋+🟢|limonk;Pomarańcze|🍊|pomarancz;Mandarynki|🍊+🟠|mandaryn,klementyn;Grejpfrut|🍊+🔴|grejpfrut,pomel;Gruszki|🍐|gruszk;
    Winogrona|🍇|winogron;Truskawki|🍓|truskawk;Maliny|🍓+🔴|malin;Borówki|🫐|borow,jagod;Jeżyny|🫐+⚫|jezyn;Kiwi|🥝|kiwi;Arbuz|🍉|arbuz;Melon|🍈|melon;Brzoskwinie|🍑|brzoskwin;Nektaryny|🍑+🔴|nektaryn;
    Morele|🍑+🟠|morel;Śliwki|🍇+🟣|sliwk;Wiśnie|🍒|wisni;Czereśnie|🍒+❤️|czeresni;Ananas|🍍|ananas;Mango|🥭|mang;Granat|🍎+❤️|granat;Kokos|🥥|kokos$,kokosa$;Figi|🍐+🟣|figi$,figa$;Daktyle|🌴|daktyl;
    Rodzynki|🍇+🟤|rodzyn;Żurawina|🍒+🔴|zurawin;Suszone owoce|🍑+☀️|suszon;Rabarbar|🌱+🍓|rabarbar;Porzeczki|🍒+⚫|porzeczk,agrest;Owoce na koktajl|🍓+🥤|owoce na kok` },
  { id: 'pieczywo', name: 'Pieczywo', short: 'Pieczywo', color: 'amber', icon: '🥖', items: `
    Chleb|🍞|chleb;Chleb razowy|🍞+🌾|chleb raz,chleb zytni,chleb peln,razow;Chleb tostowy|🍞+🔥|chleb tost,tostow;Chleb bez glutenu|🍞+🚫|chleb bez,bezglut;Bułki|🥖|bulk,bulecz;Kajzerki|🥯+⚪|kajzer;Bułki do hamburgerów|🍔|bulki do ham,bulka do ham;Bułki do hot dogów|🌭+🥖|bulki do hot,bulki hot;
    Bagietka|🥖+🇫🇷|bagiet;Bagietka czosnkowa|🥖+🧄|bagietka czos;Grahamki|🥖+🌾|graham;Rogale|🥐|rogal;Croissanty|🥐+🧈|croissant,krosant;Tortilla|🫓|tortill,wrap;Pita|🥙|pita$,pity$;Bajgle|🥯|bajgl;Ciabatta|🥖+🫒|ciabat;Chałka|🍞+🍯|chalk;
    Drożdżówki|🥐+🍓|drozdzow;Pączki|🍩|pacz,donut;Precle|🥨|precl;Pieczywo chrupkie|🍘+🌾|chrupk,wasa$;Bułka tarta|🍞+🥣|bulka tart,tarta bul,panier;Grzanki|🍞+🥗|grzank;Podpłomyki|🫓+🔥|podplom;Muffiny|🧁|muffin,babeczk` },
  { id: 'nabial', name: 'Nabiał i jajka', short: 'Nabiał', color: 'blue', icon: '🧀', items: `
    Mleko|🥛|mlek;Mleko bez laktozy|🥛+🚫|mleko bez,bez lakt;Mleko owsiane|🥛+🌾|mleko ows,napoj ows,owsiane mlek;Mleko migdałowe|🥛+🌰|mleko migd,napoj migd;Mleko sojowe|🥛+🫘|mleko soj,napoj soj;Jajka|🥚|jaj;Masło|🧈|masl;Margaryna|🧈+🌻|margaryn;Masło klarowane|🧈+🍳|maslo klar,ghee;
    Ser żółty|🧀|ser$,sera$,sery$,ser zol,gouda,cheddar;Ser w plastrach|🧀+🍞|ser w pl,ser topiony pl;Ser tarty|🧀+🍕|ser tart,tarty ser;Twaróg|🧀+⚪|twarog,ser bial,bialy ser;Mozzarella|🧀+🍅|mozzarel;Feta|🧀+🫒|feta$,fete$,ser feta,salatkow;Parmezan|🧀+🍝|parmez,grana;Camembert|🧀+🍇|camemb,brie$;Ser kozi|🧀+🐐|ser koz,kozi ser;Ser pleśniowy|🧀+🔵|ser ples,gorgonz,roquef;Halloumi|🧀+🔥|hallou;Oscypek|🧀+🐑|oscyp;Ser topiony|🧀+💧|ser top,topion;Mascarpone|🥣+🍰|mascarp,ricott;
    Serek|🥣+🧀|serek,serk;Serek wiejski|🥣+🐄|serek wiej,wiejsk;Serek śmietankowy|🥣+🥯|serek smiet,serek kan,philadel,almette;Jogurt naturalny|🥣|jogurt;Jogurt grecki|🥣+🫒|jogurt gr,grecki jog,skyr;Jogurt owocowy|🥣+🍓|jogurt owoc,jogurt trus;Jogurt pitny|🥤+🍓|jogurt pit;Śmietana|🥛+🥄|smietan;Śmietanka 30%|🥛+🍰|smietank,kremowk;
    Kefir|🥛+💙|kefir;Maślanka|🥛+🧈|maslank;Śmietanka do kawy|🥛+☕|smietanka do,mleko do kaw;Hummus|🥣+🫘|humus,hummus;Tofu|🧊+🫘|tofu;Deser mleczny|🍮+🥛|deser,monte$,danio$;Drożdże świeże|🧈+🍞|drozdze sw` },
  { id: 'mieso', name: 'Mięso i ryby', short: 'Mięso i ryby', color: 'red', icon: '🥩', items: `
    Kurczak|🍗|kurcz,udka,skrzydelk;Filet z kurczaka|🍗+🔪|filet z kur,pierś z kur,piersi z kur;Kurczak cały|🐔|kurczak cal;Indyk|🦃|indyk,filet z ind;Mięso mielone|🥩+🍝|mielon,mies;Wołowina|🥩|wolow;Stek|🥩+🔥|stek,antrykot;Schab|🍖|schab;Karkówka|🍖+🔥|karkow;Żeberka|🍖+🍯|zeberk;Łopatka|🐖|lopatk,wieprz;Kaczka|🦆|kacz;Wątróbka|🥩+🧅|watrob;
    Szynka|🥓+🍞|szynk,wedlin,polędwic,poledwic;Boczek|🥓|bocz;Salami|🍕+🥩|salami;Szynka parmeńska|🥓+🍈|szynka parm,prosciut;Parówki|🌭|parow;Kiełbasa|🌭+🔥|kielbas;Kabanosy|🌭+🎒|kabanos;Kaszanka|🌭+⚫|kaszank;Pasztet|🥫+🍞|pasztet;Hamburgery|🍔+🥩|hamburg,burger;
    Łosoś|🍣|losos;Ryby|🐟|ryb,pstrag,mintaj;Dorsz|🐟+⚪|dorsz;Tuńczyk|🥫+🐟|tuncz;Śledzie|🐟+🧅|sledz;Makrela wędzona|🐟+🔥|makrel,wedzon;Szprotki|🥫+🐠|szprot,sardyn;Krewetki|🦐|krewet;Owoce morza|🦑|owoce mor,kalmar,malz;Paluszki krabowe|🦀|paluszki kr,surimi;Łosoś wędzony|🍣+🔥|losos wedz;Kawior|🥄+🐟|kawior` },
  { id: 'mrozonki', name: 'Mrożonki', short: 'Mrożonki', color: 'cyan', icon: '🧊', items: `
    Lody|🍨|lod;Lody na patyku|🍦|lody na,lody pat;Sorbet|🍧|sorbet;Pizza mrożona|🍕|pizz;Frytki|🍟|frytk;Warzywa mrożone|🥦+🧊|mrozon,warzywa mroz,warzywa na pat;Szpinak mrożony|🥬+🧊|szpinak mroz;Owoce mrożone|🍓+🧊|owoce mroz,mrozone ow,truskawki mroz,mrozone trus;Groszek mrożony|🫛+🧊|groszek mroz;
    Pierogi|🥟|pierog,pierozk;Uszka|🥟+🍲|uszka$;Pyzy|🥟+🥩|pyzy,kluski,kopytk;Paluszki rybne|🐟+🧊|paluszki ryb;Nuggetsy|🍗+🧊|nuggets,nagets;Krokiety|🥟+🍄|krokiet;Zapiekanki|🥖+🍄|zapiekan;Knedle|🥟+🍓|knedl;Kostki lodu|🧊|kostki lod,lod$;Ciasto francuskie|🥐+🧊|ciasto fran;Zupa mrożona|🍲+🧊|zupa mroz` },
  { id: 'spizarnia', name: 'Spiżarnia', short: 'Spiżarnia', color: 'orange', icon: '🍝', items: `
    Makaron|🍝|makaron;Spaghetti|🍝+🍅|spaghet;Penne|🍝+🟡|penne,swider,kokardk;Lasagne|🍝+🧀|lasag,lazan;Makaron ryżowy|🍜|makaron ryz,makaron chin,noodle;Zupka instant|🍜+⚡|zupka,vifon;Ryż|🍚|ryz;Ryż basmati|🍚+🍛|basmat,ryz jasm;Ryż do sushi|🍙|ryz do sus;Kasza gryczana|🌾+🟤|kasz;Kasza jaglana|🌾+🟡|kasza jag,jaglan;Kasza jęczmienna|🌾|kasza jecz;Kuskus|🥣+🌾|kuskus,bulgur;Komosa ryżowa|🌾+🔴|komos,quinoa;
    Mąka|🌾+⚪|maka$,maki$,make$,maka psz;Mąka ziemniaczana|🥔+⚪|maka ziem,skrobi;Cukier|🧂+🍬|cukier$,cukru;Cukier puder|🧂+❄️|cukier pud;Cukier brązowy|🧂+🟤|cukier br,cukier trzc;Ksylitol|🧂+🌿|ksylit,erytry,stewi,slodzik;Płatki owsiane|🥣+🌾|platki ows,owsian;Płatki śniadaniowe|🥣+🌽|platk,cheerio,nesqui;Musli|🥣+🌰|musli,granol;Otręby|🌾+🥄|otreb;
    Pomidory w puszce|🥫+🍅|pomidory w pusz,krojone pom,pomidory kroj;Passata|🫙+🍅|passat,przecier;Koncentrat pomidorowy|🥫+🔴|koncentrat;Ciecierzyca|🫘+🟡|ciecierz;Soczewica|🫘+🟠|soczewic;Fasola|🫘|fasol;Fasola w puszce|🥫+🫘|fasola w,fasola kons,fasola czerw;Kukurydza w puszce|🥫+🌽|kukurydza w,kukurydza kons;Groszek w puszce|🥫+🫛|groszek w,groszek kons;Ananas w puszce|🥫+🍍|ananas w,ananas kons;Brzoskwinie w puszce|🥫+🍑|brzoskwinie w;
    Ogórki kiszone|🫙+🥒|ogorki kisz,kiszone ogork;Ogórki konserwowe|🥫+🥒|ogorki kons,korniszon;Kapusta kiszona|🫙+🥬|kapusta kisz,kiszona kap;Oliwki|🫒|oliwki;Suszone pomidory|🫙+☀️|suszone pom;Dżem|🫙+🍓|dzem,konfitur;Powidła|🫙+🍇|powidl;Miód|🍯|miod;Masło orzechowe|🥜+🧈|maslo orz;Krem czekoladowy|🫙+🍫|nutell,krem czek,krem orz;
    Mleko kokosowe|🥥+🥛|mleko kok,wiorki kok;Bulion|🍲+🧊|bulion,kostk ros,rosol;Zupa|🍲|zup;Żurek|🍲+🥚|zurek,barszcz;Drożdże|🍞+🫧|drozdz;Proszek do pieczenia|🧁+⚪|proszek do piecz,soda oczy;Cukier wanilinowy|🧁+🌼|cukier wan,wanili;Kakao do pieczenia|🧁+🍫|kakao do pie;Żelatyna|🍮+🧊|zelatyn;Siemię lniane|🌾+🌱|siemi;Słonecznik|🌻|slonecznik;Pestki dyni|🎃+🌰|pestk;Chia|🥄+⚫|chia` },
  { id: 'sosy', name: 'Przyprawy i sosy', short: 'Przyprawy', color: 'brown', icon: '🧂', items: `
    Sól|🧂|sol$,soli$;Pieprz|🧂+⚫|pieprz;Papryka słodka|🧂+🌶️|papryka slod,papryka miel,papryka wedz,papryka ostra;Oregano|🌿+🍕|oregan,ziola;Cynamon|🍥|cynamon;Kurkuma|🧂+🟡|kurkum;Curry|🍛|curry;Czosnek granulowany|🧄+🧂|czosnek gran;Liść laurowy|🍃+🍲|lisc,ziele ang;Kminek|🧂+🌾|kmin;Przyprawa do kurczaka|🧂+🍗|przypraw;Bazylia suszona|🌿+🧂|bazylia sus;Gałka muszkatołowa|🌰+🧂|galk;
    Olej|🌻+💧|olej;Oliwa|🫒+💧|oliw;Olej kokosowy|🥥+💧|olej kok;Ocet|🫙+💧|ocet,octu$;Ocet balsamiczny|🍇+💧|balsamicz,ocet bal;Ketchup|🍅+🍟|keczup,ketchup;Musztarda|🌭+🟡|musztard;Majonez|🥚+🫙|majonez;Sos sojowy|🍶|sos$,sosu$,sos soj;Sos pomidorowy|🫙+🍝|sos pom,sos do spag;Pesto|🫙+🌿|pesto;Sos BBQ|🍖+🫙|sos bar,sos bbq;Sos czosnkowy|🧄+🥣|sos czos;Sos ostry|🌶️+🔥|sos ostr,tabasco,sriracha;Chrzan|🫙+⚪|chrzan;Ćwikła|🫙+🍠|cwikl;Sos słodko-kwaśny|🍍+🥣|sos slod;Syrop klonowy|🥞+🍁|syrop klon;Tahini|🫙+🌾|tahin` },
  { id: 'slodycze', name: 'Słodycze i przekąski', short: 'Słodycze', color: 'purple', icon: '🍫', items: `
    Czekolada|🍫|czekolad;Czekolada gorzka|🍫+⚫|czekolada gor,gorzka cz;Ciastka|🍪|ciastk;Herbatniki|🍪+🫖|herbatnik;Biszkopty|🍪+🟡|biszkopt;Pierniki|🍪+🎄|piernik;Ciasto|🍰|ciasto$,ciasta$;Tort|🎂|tort;Szarlotka|🥧|szarlot;Babeczki|🧁+🍓|babeczk;Batoniki|🍫+🥜|baton;Cukierki|🍬|cukierk;Żelki|🐻+🍬|zelk;Lizaki|🍭|lizak;Guma do żucia|🍬+🌿|gum;Miętówki|🍬+❄️|mietowk,tictac;
    Chipsy|🥔+🥓|chips,czips;Nachos|🌮|nachos;Popcorn|🍿|popcorn;Paluszki|🥨+🧂|paluszk;Chrupki kukurydziane|🌽+🥨|chrupki kuk,chrupki;Krakersy|🍘|krakers;Wafle ryżowe|🍘+🍚|wafle ryz;Wafelki|🧇|wafel,wafl;Orzechy włoskie|🌰|orzech,orzesz;Orzeszki ziemne|🥜|orzeszki,orzechy ziem,fistasz;Migdały|🌰+🟤|migdal;Nerkowce|🥜+🟡|nerkow;Pistacje|🥜+🟢|pistacj;Mieszanka studencka|🥜+🍇|mieszank,bakal;
    Budyń|🍮|budyn;Kisiel|🍮+🍓|kisiel;Galaretka|🍮+🔴|galaret;Pianki marshmallow|🍡|piank,marshmal;Chałwa|🍫+🌾|chalw;Baton proteinowy|🍫+💪|baton prot,proteinow;Bita śmietana|🍦+🍓|bita sm;Rurki do lodów|🍦+🧇|rurki,wafle do lod` },
  { id: 'napoje', name: 'Napoje', short: 'Napoje', color: 'indigo', icon: '🧃', items: `
    Woda niegazowana|💧|wod;Woda gazowana|💧+🫧|woda gaz;Woda smakowa|💧+🍋|woda smak;Sok pomarańczowy|🧃+🍊|sok$,soki$,soku$,sok pom;Sok jabłkowy|🧃+🍎|sok jab;Sok pomidorowy|🧃+🍅|sok pomid;Sok wieloowocowy|🧃|sok wiel,nektar,multiwit;Sok marchwiowy|🧃+🥕|sok march,kubus;Kompot|🍹|kompot;Smoothie|🥤+🫐|smooth;
    Cola|🥤|cola$,cole$,coca,pepsi;Cola zero|🥤+⚫|cola zer,cola light,pepsi max;Fanta|🥤+🍊|fant,oranzad;Sprite|🥤+🍋|sprit,7up;Lemoniada|🍋+🧊|lemoniad,napoj;Ice tea|🍹+🧊|ice tea,mrozona herb;Tonik|🥤+🫧|tonik;Energetyk|🥤+⚡|energet,red bull,monster;Izotonik|🥤+💪|izoton;
    Kawa ziarnista|☕+🫘|kawa$,kawy$,kawe$,kawa ziar;Kawa mielona|☕+🟤|kawa miel;Kawa rozpuszczalna|☕|kawa rozp,inka$;Kapsułki do kawy|☕+💊|kapsulki do kaw,kapsulki kaw;Herbata czarna|🫖|herbat;Herbata zielona|🍵|herbata ziel,zielona herb,matcha;Herbata owocowa|🫖+🍓|herbata owoc;Herbata miętowa|🫖+🌿|herbata miet,rumian,ziolowa;Kakao|🍫+🥛|kakao;Syrop owocowy|🍹+🍓|syrop,sok mal` },
  { id: 'alkohol', name: 'Alkohol', short: 'Alkohol', color: 'red', icon: '🍷', items: `
    Piwo|🍺|piw;Piwo bezalkoholowe|🍺+🚫|piwo bez,piwo 0;Wino czerwone|🍷|win;Wino białe|🍾+🍇|wino bial,biale win;Prosecco|🥂|prosec;Szampan|🍾|szampan;Wódka|🍸|wodka$,wodki$,wodke$;Whisky|🥃|whisk,bourbon,rum$;Gin|🍸+🍋|gin$;Aperol|🍹+🍊|aperol;Likier|🥃+🍒|likier,nalewk;Cydr|🍺+🍎|cydr` },
  { id: 'chemia', name: 'Dom i chemia', short: 'Dom', color: 'teal', icon: '🧽', items: `
    Papier toaletowy|🧻|papier toal,papier$;Ręczniki papierowe|🧻+🧽|reczniki pap,recznik;Płyn do naczyń|🧴+🍽️|plyn do nacz,plyn$,ludwik,fairy;Tabletki do zmywarki|🧼+🍽️|tabletki do zm,do zmyw,kapsulki do zmyw;Sól do zmywarki|🧂+🍽️|sol do zmyw;Nabłyszczacz|✨+🍽️|nablyszcz;Gąbki|🧽|gabk,zmywak;Ściereczki|🧽+🔵|scierecz,mikrofibr;
    Płyn do prania|🧺+💧|plyn do pran,zel do pran;Proszek do prania|🧺|proszek,do pran;Kapsułki do prania|🧺+💊|kapsulki do pran;Płyn do płukania|🧺+🌸|plyn do pluk,plukan;Odplamiacz|👕+✨|odplam,vanish;Wybielacz|👕+⚪|wybiel;Chusteczki do prania|👕+🧻|chusteczki do pran;
    Płyn do podłóg|🪣|plyn do podl;Płyn do WC|🚽|plyn do wc,domestos;Kostki do WC|🚽+🌸|kostki do wc,kostka do wc;Płyn do szyb|🪟|plyn do szyb;Płyn uniwersalny|🧴+✨|plyn uniw,ajax,cif$;Odkamieniacz|💧+⚪|odkam;Udrażniacz|🪠|udrozn,udrazn,kret$;Worki na śmieci|🗑️|work;Folia aluminiowa|🍽️+✨|foli;Papier do pieczenia|📜|papier do piecz;Woreczki śniadaniowe|🛍️+🥪|woreczk,torebki sn;Folia spożywcza|🍽️+💧|folia spoz;
    Serwetki|🧻+🌸|serwet;Rękawiczki gumowe|🧤|rekawicz;Mop|🧹+💧|mop;Miotła|🧹|miotl,szczotka do zam;Baterie|🔋|bateri;Żarówki|💡|zarow;Świeczki|🕯️|swiec;Zapałki|🔥|zapalk,zapalnicz,rozpalk;Odświeżacz powietrza|🌸+💨|odswiez;Środek na owady|🦟|srodek na,na koma,na mrowk;
    Kwiaty|💐|kwiat;Ziemia do kwiatów|🪴+🟤|ziemia;Nawóz|🪴+💧|nawoz,odzywka do kw;Doniczka|🪴+⚪|donic;Taśma klejąca|📦|tasm;Klej|🧴+📦|klej;Długopisy|🖊️|dlugop,zeszyt;Prezent|🎁|prezent,papier ozd;Kartka|💌|kartk;Torba na zakupy|🛍️|torb,siatk;Węgiel do grilla|🔥+🍖|wegiel,brykiet` },
  { id: 'higiena', name: 'Higiena i apteka', short: 'Higiena', color: 'cyan', icon: '🧴', items: `
    Mydło|🧼|mydl;Mydło w płynie|🧼+💧|mydlo w;Szampon|🧴+🫧|szampon;Odżywka do włosów|🧴+💆|odzywk,maska do wl;Żel pod prysznic|🚿|zel$,zel pod;Płyn do kąpieli|🛁|plyn do kap,sol do kap;Dezodorant|🧴+💨|dezodor,antyperspir;Krem do rąk|🧴+👐|krem do rak;Krem do twarzy|🧴+🌸|krem$,kremu$,krem do tw;Balsam do ciała|🧴+🌿|balsam;Krem z filtrem|🧴+☀️|krem z fil,krem do op,filtr uv;
    Pasta do zębów|🪥+🧴|pasta do zeb;Szczoteczka|🪥|szczotecz;Nić dentystyczna|🦷|nic dent,nitk;Płyn do ust|🦷+💧|plyn do ust,plyn do plukania u;Chusteczki|🤧|chustecz;Maszynki do golenia|🪒|maszynk,zyletk;Pianka do golenia|🪒+🫧|pianka do gol;Waciki|☁️|wacik,platki kos,wata$;Patyczki do uszu|👂|patycz;Podpaski|🩷|podpas,wkladk;Tampony|🩷+💧|tampon;
    Plastry|🩹|plast;Tabletki przeciwbólowe|💊|leki$,lek$,ibuprom,apap,paracet,nurofen,przeciwbol;Witamina C|💊+🍊|witamin;Witamina D|💊+☀️|witamina d;Magnez|💊+💪|magnez;Syrop na kaszel|🥄+🤧|syrop na;Tabletki na gardło|💊+❄️|tabletki na g,na gardl;Krople do nosa|👃|krople;Żel do dezynfekcji|🧴+🛡️|dezynf;Termometr|🌡️|termometr;Lakier do włosów|💇|lakier do wl;Farba do włosów|💇+🎨|farba do wl;Zmywacz do paznokci|💅|zmywacz,lakier do paz;Płyn micelarny|🧴+👁️|micelar,demakij;Bandaż|🩹+⚪|bandaz,gaza$` },
  { id: 'dziecko', name: 'Dziecko', short: 'Dziecko', color: 'amber', icon: '🧸', items: `
    Pieluchy|👶|pieluch,pampers;Chusteczki nawilżane|🧻+👶|chusteczki naw,nawilzan;Mleko modyfikowane|🍼|mleko mod,bebilon,bebiko,nan$;Kaszka|🥣+👶|kaszk;Mus owocowy|🍎+👶|mus$,musy$,mus ow,tubk;Obiadek w słoiczku|🫙+👶|sloicz,obiadek;Chrupki dla dzieci|🌽+👶|chrupki dla;Soczek|🧃+👶|soczk,soczek;Butelka|🍼+💧|butelk;Smoczek|👶+❤️|smocz;
    Krem na odparzenia|🧴+👶|sudocrem,odparz,krem na odp;Płyn do kąpieli dla dzieci|🛁+👶|plyn do kapieli dla;Szampon dla dzieci|🫧+👶|szampon dla;Kredki|🖍️|kredk,flamast;Plastelina|🎨|plastel,farbk;Zabawka|🧸|zabawk;Bańki mydlane|🫧|bank;Balony|🎈|balon;Naklejki|⭐|naklej` },
  { id: 'zwierzaki', name: 'Zwierzaki', short: 'Zwierzaki', color: 'brown', icon: '🐾', items: `
    Karma dla kota|🐈|karma,karmy$,karme$,dla kota,saszetk;Karma mokra dla kota|🥫+🐈|mokra dla k;Żwirek|🐈+⚪|zwir;Przysmaki dla kota|🐈+🐟|przysmaki dla k;Karma dla psa|🐕|dla psa,karma dla p;Karma mokra dla psa|🥫+🐕|mokra dla p;Przysmaki dla psa|🦴|przysmak;Woreczki na psie kupy|🐕+🗑️|woreczki na p,worki dla p;
    Karma dla ryb|🐠|dla ryb;Karma dla ptaków|🐦|dla ptak,slonina;Karma dla królika|🐇|dla krol,dla chom,sian;Zabawka dla kota|🧶|zabawka dla` },
  { id: 'inne', name: 'Inne', short: 'Inne', color: 'grey', icon: '🛒', items: `` },
];

// Lower case without Polish letters, punctuation as spaces.
export const norm = (s) => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9%]+/g, ' ').trim();

export const PRODUCTS = SHELVES.flatMap((shelf) => shelf.items.split(';').map((s) => s.trim()).filter(Boolean).map((line) => {
  const [name, icon, stems] = line.split('|');
  return { name, icon, shelf: shelf.id, key: norm(name), stems: (stems || norm(name)).split(',').map((s) => (s.endsWith('$') ? `${norm(s)}$` : norm(s))) };
}));
export const shelfOf = (id) => SHELVES.find((s) => s.id === id) || SHELVES[SHELVES.length - 1];

// Pictures in the order they stand in the sheet (tools/shop-icons.mjs draws it the same way).
// „🫙+🍓” is two of them: a jar, and a small strawberry in its corner.
export const RECENT_ICON = '🕒';
export const SHEET = [...new Set([RECENT_ICON, ...SHELVES.map((s) => s.icon), ...PRODUCTS.flatMap((p) => p.icon.split('+'))])];
export const SHEET_COLS = 16;

const BY_KEY = new Map(PRODUCTS.map((p) => [p.key, p]));
// The product a text is about: by its name, else by its stems.
export function recognise(text) {
  const key = norm(text);
  if (BY_KEY.has(key)) return BY_KEY.get(key);
  const padded = ` ${key} `;
  let best = null;
  let at = Infinity;
  let length = 0;
  for (const p of PRODUCTS) {
    for (const stem of p.stems) {
      const whole = stem.endsWith('$');
      const s = whole ? stem.slice(0, -1) : stem;
      const i = padded.indexOf(whole ? ` ${s} ` : ` ${s}`);
      if (i >= 0 && (i < at || (i === at && s.length > length))) { best = p; at = i; length = s.length; }
    }
  }
  return best;
}

// "2 mleka", "mleko x2", "Mleko ×2" → the name and how many. "Woda 1,5 l" and "10 dag szynki" stay whole: those are sizes.
export function parseItem(text) {
  const s = String(text || '').trim().replace(/\s+/g, ' ');
  const end = s.match(/^(.*\S)\s*[x×*]\s?(\d{1,2})$/i) || s.match(/^(.*\S)\s*\((\d{1,2})\)$/);
  if (end && Number(end[2]) > 0) return { name: end[1], qty: Number(end[2]) };
  const start = s.match(/^(\d{1,2})\s?[x×*]\s*(\D.*)$/i) || s.match(/^(\d{1,2})\s+(?!(?:k?g|dag|deka|m?l|litr\w*|szt\w*|op\w*|cm|m|%)\.?(?:\s|$))(\D.*)$/i);
  if (start && Number(start[1]) > 0) return { name: start[2], qty: Number(start[1]) };
  return { name: s, qty: 1 };
}
export const formatItem = (name, qty) => (qty > 1 ? `${name} ×${qty}` : name);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Typed text → things to add: split at commas and new lines (not in 1,5), a counted product gets its shelf name ("2 mleka" → Mleko ×2).
export function parseInput(text) {
  return String(text || '').replace(/(\d),(?=\d)/g, '$1\u0001').split(/[\n;,]/).map((s) => s.replace(/\u0001/g, ',')).map((s) => s.trim()).filter(Boolean).map((s) => {
    const { name, qty } = parseItem(s);
    const p = qty > 1 && !name.includes(' ') ? recognise(name) : null;
    // … only when it is that very product: „2 ryby” are not two salmons.
    return { name: p && norm(name).startsWith(p.stems[0].replace('$', '')) ? p.name : capital(name), qty };
  });
}

// How dear a product is to this home: bought often and lately.
export const rank = (h, now) => (h ? Math.sqrt(h.n || 1) / (1 + Math.max(0, now - (h.t || 0)) / (14 * 86400000)) : 0);

// Suggestions for what is being typed: own products first, then the catalogue; a name that starts with the text before one that only contains it.
export function suggest(text, history = {}, now = Date.now(), limit = 12) {
  const q = norm(parseItem(text).name);
  if (!q) return [];
  const seen = new Map();
  for (const h of Object.values(history)) seen.set(norm(h.name), { name: h.name, h });
  for (const p of PRODUCTS) seen.set(p.key, { ...seen.get(p.key), name: (seen.get(p.key) || p).name, p });
  const out = [];
  for (const [key, c] of seen) {
    const at = key.startsWith(q) ? 3 : ` ${key}`.includes(` ${q}`) ? 2 : c.p && c.p.stems.some((s) => s.startsWith(q)) ? 1 : 0;
    if (at) out.push({ name: c.name, score: at + Math.min(1.5, rank(c.h, now)) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((c) => c.name);
}

// The products shown before anything is typed: what this home buys, topped up with the basics.
const BASICS = ['Chleb', 'Mleko', 'Jajka', 'Masło', 'Pomidory', 'Banany', 'Ser żółty', 'Kurczak', 'Makaron', 'Woda niegazowana', 'Papier toaletowy', 'Kawa ziarnista'];
export function recent(history = {}, now = Date.now(), limit = 16) {
  const own = Object.values(history).sort((a, b) => rank(b, now) - rank(a, now)).map((h) => h.name);
  const keys = new Set(own.map(norm));
  const kinds = new Set(own.map(recognise));
  return [...own, ...BASICS.filter((n) => !keys.has(norm(n)) && !kinds.has(recognise(n)))].slice(0, Math.max(limit, 0));
}
