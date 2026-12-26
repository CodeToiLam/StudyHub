// Compact offline English lexicon for Duolingo-style real-word collision checks.
// Used when evaluating 1-character Damerau-Levenshtein typos so that turning a
// target word into another valid English word (e.g. "cats" -> "cat", "their" ->
// "there", "it's" -> "its") is rejected as a real mistake instead of a mild typo.

const RAW_WORDS: string[] = [
  // Function words, pronouns, determiners, auxiliaries, numbers, connectors
  'a an the and or but nor for yet so if as at by in of on to up us we he me be do go no my it is am are was were been being',
  'i you she him her his its our out who why how now not all any one two six ten may can did has had got let put set run sit win',
  'that this these those there here their theirs yours ours hers mine myself yourself himself herself itself ourselves themselves',
  'what which whom whose when where while whether though although because since until unless before after during within without',
  'above below over under across through toward towards against among between around behind beside beyond into onto upon about',
  'from with near next down back away off per via plus than then also only even just very much more most many some such each every',
  'both either neither other another same own few little less least enough quite rather almost already always never often sometimes',
  'usually seldom rarely ever still again soon once twice thrice however moreover therefore furthermore meanwhile nevertheless',
  'consequently indeed instead otherwise perhaps maybe surely really truly simply merely nearly fully partly directly closely',
  'will would shall should could might must need dare ought cannot maybe okay ok yes yeah nope hey hi bye oh ah wow',
  'zero three four five seven eight nine eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
  'thirty forty fifty sixty seventy eighty ninety hundred thousand million billion first second third fourth fifth sixth seventh eighth ninth tenth',

  // High-frequency verbs & irregular forms (A1-C1 + commonly confused pairs)
  'accept accepted accepting accepts achieve achieved achieving achieves act acted acting acts add added adding adds',
  'address addressed addressing addresses admit admitted admitting admits adopt adopted adopting adopts advance advanced',
  'advise advised advising advises affect affected affecting affects afford agree agreed agreeing agrees aim allow allowed',
  'allowing allows announce announced answer answered answering answers appear appeared appearing appears apply applied applies',
  'approach approaches argue argued arise arose arisen arrange arranged arrive arrived arriving arrives ask asked asking asks',
  'assert assess assign assist assume assumed assure attach attack attempt attend attention attract avoid avoided avoiding avoids',
  'awake awoke awoken bake baked baking balance balanced ban base based bear bore born beat beaten become became becomes',
  'begin began begun beginning begins behave believe believed believing believes belong belonged bend bent bet bind bit bitten',
  'bite bleed bled blow blew blown boil borrow borrowed break broke broken breathe breathed breathing bring brought bringing brings',
  'build built building builds burn burned burnt burst buy bought buying buys call called calling calls calm care cared careful',
  'carry carried carrying carries catch caught catching catches cause caused causing causes celebrate change changed changing changes',
  'charge chase chat check checked checking checks choose chose chosen claim clean cleaned clear cleared climb close closed',
  'collect combine come came coming comes commit communicate compare compete complain complete completed concern confirm connect',
  'consider considered consist consolidate consolidates consolidated contact contain continue continued control convert cook cooked',
  'cool copy copied correct cost costs count cover covered crack cram create created creating creates cross cry cried cut cuts',
  'damage dance dare deal dealt decide decided deciding decides declare defend defending define delay delayed delays deliver',
  'demand demonstrate demonstrated deny depend described describe describes design designed desire destroy detect determine',
  'develop developed die died differ dig dug direct disappear discover discovered discuss discussed divide double doubt draw drew',
  'drawn dream dreamed dreamt dress drink drank drunk drive drove driven drop dropped dry earn eat ate eaten edit editing edits',
  'educate effect employ enable encourage end ended enjoy enjoyed ensure enter entered escape establish estimate evaluate examine',
  'except excite exist expand expanding expect expected explain explained explore express extend face fail failed fall fell fallen',
  'fear feed fed feel felt feeling feels fight fought fill filled find found finding finds finish finished fit fix fixed fly flew',
  'flown focus focused focusing follow followed following follows forbid force forget forgot forgotten forgive form formed free',
  'freeze froze frozen gain gather generate get got gotten give gave given giving gives glance go went gone going goes grab',
  'grant greet greeted grow grew grown guess guide handle hang hung happen happened hate hear heard hearing hears heat help helped',
  'helping helps hide hid hidden hit hold held hope hoped hurt hurry hurried identify ignore imagine improve improved improving',
  'include included increase increased indicate inform insist inspect inspire install intend interest introduce invest invite',
  'inviting involve join joined joke jump keep kept keeping keeps kick kill kiss know knew known knowing knows lack land last laugh',
  'laughed launch lay laid lead led leading leads lean learn learned learnt leave left leaving leaves lend lent lie lay lain lift',
  'lifting light lit like liked liking likes limit link listen listened live lived living lives load lock look looked looking looks',
  'lose lost losing loses love loved loving loves lower lowers maintain make made making makes manage mark marry match matter',
  'matters mean meant means measure meet met meeting meets melt mention mind miss missed mix move moved moving moves name need',
  'needed needs notice noticed noticing obey obtain occur occurs occurred offer offered offering offers open opened operate',
  'oppose order ordered organize overcome own pack paint park pass passed pause paused pay paid paying pays pick place placed',
  'plan planned play played playing plays please point points pour practice practise praise prefer prepare prepared press prevent',
  'prevents prevented print printing produce progress promise promote protect protecting prove provide provided pull pulled push',
  'pushed quit raise reach reached react read reading reads realize receive received recognize recommend record recover reduce',
  'reducing refer reflect refuse regard regret reject relate relax release rely remain remember remind remove repair repeat',
  'repeatedly replace replay replays reply report represent request require requires respect respond rest result return reveal',
  'review reviewing ride rode ridden ring rang rung rise rose risen risk roll rub ruin rush rushed save saved saving saves say',
  'said saying says scare search see saw seen seeing sees seek seem seemed seems sell sold send sent sense serve shape share',
  'shared shift shine shone shoot shot shout show showed shown shut sigh sign sing sang sung sink sank sunk sleep slept sleeping',
  'slide slid slip smell smelled smile smiled smoke solve sort sound sounding sounds speak spoke spoken speed spend spent spill',
  'spin split spread stand stood star start started starting starts state stay stayed steal stole stolen stick stuck stop stopped',
  'store stretch strike struck struggle study studying succeed suffer suggest summarize suit supply support suppose surprise',
  'survive swear swore sweep swept swim swam swum swing swung take took taken taking takes talk talked talking talks tap tapped',
  'taste teach taught tear tore torn tell told telling tells tend test thank think thought throw threw thrown tie touch train',
  'trains transfer transfers travel traveled treat trust try tried turn turned understand understood unite update updates use used',
  'using uses value vary visit visited wait waited waiting waits wake woke woken walk walked walking walks want wanted wants',
  'warn wash waste watch watched wear wore worn weigh welcome whisper wish wonder work worked working works worry write wrote',
  'written yawn yield yields',

  // High-frequency nouns & commonly confused words (singular/plural/homophones)
  'ability absence accent access accident account action activity actor address adult advantage advice affair age agency agenda',
  'agent agreement air airline airport aisle aisles alarm album alcohol alternative amount analysis angel angle anger animal',
  'anniversary answer anxiety apartment apology appeal apple application appointment approach approval area argument arm army',
  'arrival art article artist aspect asphalt assessment assignment assistant assumption atmosphere attack attempt attention attitude',
  'audience author authority autumn average award awareness baby back background bag baggage balance ball band bank bar bargain',
  'barrier base baseball basis basket batch bathroom battery beach bean bear beard beat beauty bed bedroom beer beginning behavior',
  'belief bell belt bench benefit bet bicycle bike bill bin bird birth birthday bit bite black blame blanket block blood blow',
  'board boat body bomb bone book booking bookshop boot border boss bottle bottom boundary box boy brain branch brand brass bread',
  'break breakfast breath breeze brick bridge brief brother budget bug building bullet burden bus business butter button buyer',
  'cab cabin cabinet cable cafe cake calendar call calm camera camp campaign campus can canal cancer candidate cap capacity capital',
  'captain car card career carpet carrier carrot carry case cash cast cat catch category cattle cause cave ceiling celebration cell',
  'center centre century chain chair challenge champion chance change channel chapter character charge charity chart chase chat',
  'check cheek cheese chef chemical chest chestnut chestnuts chicken chief child children chin chip choice church cigarette circle',
  'circumstance citizen city claim class classic classroom clause clay cleaner client climate clock cloth clothes cloud club clue',
  'coach coal coast coat code coffee coin cold colleague collection college color colour column combination comfort command comment',
  'commercial commission committee common communication community commuter commuters company comparison competition complaint',
  'complex component computer concentration concept concern conclusion concrete condition conference confidence conflict confusion',
  'connection consequence conservation consideration construction contact context contract contrast contribution control conversation',
  'cookie cooking copy corner corporation cost cottage cotton couch council counsel count country countryside county couple courage',
  'course court cousin cover cow crack craft crash cream creation credit crew crime crisis critic criticism crop crowd crown',
  'culture cup cure curiosity currency current curve custom customer cut cycle dad daily damage dance danger dark data database',
  'date daughter dawn day deal dealer death debate debt decade decision deck decline decoration deer defeat defense defence degree',
  'delay delight delivery demand democracy department departure dependence depression depth desert design designer desire desk',
  'dessert detail detection device diagram dialogue diary dictation diet difference difficulty dig dinner direction director dirt',
  'disaster discipline discount discovery disease dish disk display dispute distance distribution district division doctor document',
  'dog dollar door dot doubt draft drama drawer dream dress drink driver drop drug drum duck dust duty ear earth ease east economy',
  'edge edition editor education effect efficiency effort egg ego election electricity element elevator email emergency emotion',
  'emphasis empire employee employer employment energy engine engineer engineering enterprise entertainment enthusiasm entrance',
  'entry envelope environment episode equipment era error escape essay essence estate estimate evening event evidence exam example',
  'exception exchange excitement excuse exercise exhibition existence exit expansion expectation expense experience experiment expert',
  'explanation expression extension extent eye eyebrow face facility fact factor factory failure faith fall fame family fan farm',
  'farmer fashion fate father fault favor favour fear feature fee feedback feeling feet fellow fence festival fever fiber field',
  'figure file film filter final finance finger finish fire firm fish fist flag flame flash flavor flavour flight floor flour',
  'flow flower flu focus fog fold folk food fool foot football force forest fork form format formula fortune foundation frame',
  'freedom friction friend friendship front fruit fuel fun function fund furniture future gallery game gap garage garden garlic',
  'gas gate gather gear gender generation genius genre gesture ghost gift girl girlfriend glad glass glove goal god gold golf good',
  'goods government grace grade grain grammar grand grandfather grandmother grape grass gratitude grave gravity grease greed ground',
  'group growth guarantee guard guest guidance guide guilt guitar gum gun guy gym habit habits hair half hall ham hand handle',
  'harbor harbour harm harmony hat hate head headline health heap heart heat heatwave heatwaves heaven heel height hell help helper',
  'herb hero hesitation hill hip hippocampus history hobby hole holiday home homework honey honor honour hook hope horizon horn',
  'horror horse hospital host hotel hour hours house household housing human humor humour hunger hunt hurry husband ice idea ideal',
  'identity illness image imagination impact importance impression improvement inch incident income increase index individual industry',
  'infection inflation influence info information ingredient injury ink inn insect inside insight inspection inspector inspiration',
  'instance instinct instruction instrument insurance integrity intelligence intention interaction interest interior internet',
  'interpretation interval interview introduction invention investor invitation iron island issue item jacket jam jar jaw jazz jeans',
  'jet jewel job joint joke journal journalist journey joy judge judgment juice jump jury justice justification key keyboard kick',
  'kid kind king kiss kit kitchen knee knife knock knot knowledge lab label labor labour lack ladder lady lake lamp land landing',
  'landscape lane language lap laptop large laser latte laugh laughter laundry law lawn lawyer layer layout lead leader leadership',
  'leaf league leak leather lecture leg legend leisure lemon length lens lesson letter level liability liberty library license lie',
  'life lifestyle lift light lightning limb limit line linen link lion lip liquid list listener listening literature litter liver',
  'load loan lobby location lock log logic loop lord loss lot lounge love lover luck luggage lunch lung luxury machine magazine',
  'magic magnet mail main maintenance majority maker male mall man management manager manner manners manufacturer map maple march',
  'margin margins mark market marketing marriage mask mass master match mate material math matter maximum mayor meal meaning means',
  'meat mechanic mechanism media medicine medium melody member membership memo memory men menu mercy mess message messages metal',
  'meter method microphone middle midnight mile milk mill mind mine miner minimum minister minor minority minute minutes mirror',
  'mission mistake misunderstanding misunderstandings mix mixture mobile mode model moment money monitor monkey month months mood',
  'moon moral morning morning mosque mother motion motive motor mountain mouse mouth move movement movie mud muffin muffins mug',
  'muscle museum music musician myth nail name nation nature navy neck need needle neighbor neighbour neighborhood neighborhoods',
  'nerve nest net network networks news newspaper night nights noise noon norm north nose note notebook notes notice notion novel',
  'number nurse nut oak object objective obligation observation occasion ocean odd odor odour offense offer office officer oil onion',
  'opening opera operation opinion opponent opportunity opposite option orange orbit orchard order organ organization origin outcome',
  'outline output oven overhead owner owners pace pack package packet page pain paint painter painting pair palace pan panel panic',
  'pants paper paperback parade paragraph parcel parent park parking part participant partner partnership party pass passage passenger',
  'passion passport past paste path patience patient pattern pause pavement paw pay payment peace peach peak peanut pear pearl pen',
  'penalty pencil penny people pepper percentage perception perfection performance perfume period permission person personality',
  'perspective pet phase phenomenon phone photo photograph phrase phrases piano pick picnic picture pie piece pier pig pile pill',
  'pilot pin pine pink pipe pit pitch pity pizza place plain plan plane planet planner planners plant plastic plate platform player',
  'pleasure plenty plot plug pocket poem poet poetry point poison pole police policy polish politeness politics pollution pond pool',
  'pop porch pork port portion portrait pose position possibility post poster pot potato potential pound poverty powder power practice',
  'praise prayer precision preference prefix prejudice premise preparation presence present presentation president press pressure',
  'price pride priest prince princess principal principle print priority prison privacy prize probability problem procedure process',
  'producer product production profession professor profile profit program progress project promise promotion proof property proposal',
  'prospect protection protest pride proud province psychology pub public publication pull pump punch pupil purchase purpose purse',
  'puzzle quality quantity quarter queen question questions queue quiet quote race rack radiation radio rail rain rainbow range rank',
  'rat rate ratio raw ray reaction reader reading reality realm reason receipt reception recipe recognition recommendation record',
  'recording recovery recreation reduction reference reflection reform refrigerator refusal region register regret regular regulation',
  'rejection relation relationship relative relief religion remainder remark remedy reminder rent repair replacement reply report',
  'reporter request requirement rescue research researcher researchers reserve reservoir resident resistance resolution resort resource',
  'respect response responsibility rest restaurant restoration restriction result retail retention retirement retreat return revenue',
  'review revolution reward rhythm rib ribbon rice riddle ride ridge right ring riot rise risk rival river road roar robe robot',
  'rock rocket rod role roll romance roof room root rope rose round route routine routines row rub rubber ruin rule ruler rumor',
  'rumour runner rush rust sack safety sail sailor salad salary sale salmon salt sample sand sandwich satellite satisfaction sauce',
  'sausage saving scale scandal scar scare scene schedule scheme scholar scholarship school science scientist scope score screen',
  'script sculpture sea seal seam search season seat second secret secretary section sector security seed segment selection self',
  'seller senate senator sensation sense sentence sequence series servant service session sessions set setting settlement shadow',
  'shaft shake shame shape share shark shed sheep sheet shelf shell shelter shield shift shine ship shirt shock shoe shop shore',
  'shortage shot shoulder shout show shower shrimp side sidewalk sigh sight sign signal signature silence silk silver similarity',
  'sin sincerity singer single sink sir sister site situation size skill skills skin skirt skull sky slab slang slap slave sleep',
  'sleeve slice slide slope slot smile smoke smooth snack snake snap snow soap soccer society sock socket sofa software soil solar',
  'soldier solid solution son song soul soup source south space span spark speaker specialist species specification spectrum speech',
  'speed spell spelling sphere spice spider spike spine spirit spit splash spoon sport spot spouse spray spring square squeeze stab',
  'stack stadium staff stage stain stair staircase stake stall stamp stance standard star stare start state statement station statue',
  'status steak steam steel steep stem step stick stiffness still stimulus stitch stock stomach stone stool stop storage store storm',
  'story stove strain stranger strategy straw strawberry streak stream street strength stress stretch stride strike string strip',
  'stripe stroke structure struggle student studio study stuff style subject substance substitute suburb success suffering sugar',
  'suggestion suit suitcase sum summary summer sun sunlight sunrise sunset sunshine super supper supply support surface surgeon',
  'surgery surplus surprise survey suspect suspicion sweater sweep sweet swim swing switch sword symbol sympathy symptom system',
  'table tablet tackle tag tail tailor tale talent talk tank tap tape target task taste tax taxi tea teacher team teammate teammates',
  'tear technology teenager telephone telescope television temperature temple temptation tenant tendency tennis tension tent term',
  'terminal terrace terrain terror test text texture thanks theater theatre theft theme theory therapy thigh thing things thinker',
  'thinking thirst thorn thought thread threat threshold throat throne thumb thunder ticket tide tie tiger tile tilt timber time',
  'timeline timetable tip tire tissue title toast toe toilet token tolerance tomato tomb tone tongue tonight tool tooth top topic',
  'torch torment total touch tour tourism tourist tournament towel tower town toy trace traces track tractor trade tradition traffic',
  'tragedy trail trailer train trainer training trait transaction transcript transfer transition translation transmission trap trash',
  'travel traveler tray treasure treat treatment treaty tree trees trend trial triangle tribe trick trip triumph trolley troop',
  'trouble trousers truck trunk trust truth tub tube tune tunnel turkey turn turning turtle tutor twin twist type umbrella uncle',
  'understanding unemployment union unit unity universe university update upload upper urban urge urgency usage user utility vacation',
  'vacuum valley value van variety vase vault vegetable vehicle veil vein velvet vendor venture verb verdict verse version vessel',
  'veteran vice victory video view viewer village villain vine vinegar violation violence violin virtue virus visa vision visit',
  'visitor vitamin vocabulary voice volcano volume volunteer vote voter voucher vowel voyage wage wagon waist wait waiter waitress',
  'wake walk wall wallet walnut wander war warehouse warmth warning warrant warrior wash waste watch water waterfall wave wax way',
  'weakness wealth weapon wear weather web website wedding weed week weekend weight welcome welfare well west whale wheat wheel',
  'whisper whistle whole width wife wild wilderness will willpower wind window windows wine wing winner winter wire wisdom wish wit',
  'witness wolf woman women wonder wood wool word words work workday worker workers workshop world worm worry worship wound wrap',
  'wrapper wreck wrist writer writers writing yard yarn year years yellow yesterday yogurt youth zone zones',

  // High-frequency adjectives, adverbs, and confusable minimal pairs
  'able absent absolute abstract absurd academic acceptable accurate active actual acute additional adequate adjacent administrative',
  'advanced afraid aggressive agreeable ahead alive allergic alone amazing ambitious ancient angry annual anxious apparent appropriate',
  'artificial artistic asleep asleep athletic attractive automatic automatically available average awake aware awesome awful awkward',
  'bad bald bare basic beautiful beige beloved beneficial big bitter bizarre blank blind blond bloody blue bold boring brave brief',
  'bright brilliant broad broken brown brutal busy calm capable careful careless casual cautious central certain cheap cheerful',
  'chemical chief chilly chronic circular civic civil classic classical clean clear clever close closed clumsy coarse coastal cold',
  'colorful colourful comfortable comic commercial common compact comparable competitive complex complicated comprehensive confident',
  'conscious conservative considerable consistent consistently constant constructive contemporary content convenient conventional cool',
  'cooperative core corporate correct costly cozy crazy creative credible criminal crisp critical crooked crowded cruel cultural',
  'curious current cute damp dangerous dark dead deaf dear decent deep defensive delicate delicious dense dependent desperate detailed',
  'different difficult digital dim diplomatic dirty disappointed distant distinct distributed diverse dizzy domestic dominant double',
  'downstairs dramatic drastic dreadful dry dull dumb durable dusty eager early earnest eastern easy eccentric economic economical',
  'educational effective efficient elaborate elastic elder elderly electric electrical electronic elegant elementary eligible elite',
  'embarrassed emotional empty endless energetic enormous entire equal equivalent essential eternal ethical ethnic evil exact',
  'excellent excessive excited exciting exclusive exhausted existing exotic expensive experienced experimental expert explicit',
  'extra extraordinary extreme faint fair fake false familiar famous fancy far fast fat fatal favorite favourite fearful federal',
  'female fierce final financial fine firm first fiscal fit fixed flat flexible floral fluent foggy fond foolish foreign formal',
  'former fortunate fragile fragrant frank frantic free frequent fresh friendly frightened front frozen full fun funny furious',
  'fuzzy general generous gentle genuine giant glad global gloomy glorious golden good gorgeous gradual gradually grand graphic',
  'grateful gray great greedy green grey grim gross guilty hairy handsome handy happy hard harsh healthy heavy helpful helpless',
  'hidden high historic historical hollow honest honorable honourable hopeful horrible hot huge humble humid humorous hungry icy',
  'ideal identical idle illegal ill immediate immediately immense immune impatient important impossible impressive inaccurate inadequate',
  'incomplete incredible independent indirect indoor industrial inevitable inexpensive inferior infinite informal initial inner innocent',
  'instant intact intellectual intelligent intense intensive interactive interesting internal international intimate invalid invisible',
  'involved jealous joint jolly joyful juicy junior keen kind kinetic large last late later latest lazy legal legitimate level liable',
  'liberal light likely limited linear liquid literal literary live lively local logical lonely long loose loud lovely low lower loyal',
  'lucky lunar mad magic magnetic magnificent main major male manual marginal marine maritime married marvelous marvellous massive',
  'mature maximum mean meaningful mechanical medical medieval medium mellow mental merciful mere messy mild military minimal minor',
  'miraculous miserable missing mobile mock moderate modern modest moist molecular monetary monthly moral mortal muddy multiple',
  'municipal musical mutual mysterious naked narrow nasty national native natural neat necessary negative nervous neutral new newly',
  'nice nimble noble noisy nominal non normal northern notable noted novel nuclear numerous nutritious obedient objective obscure',
  'obvious odd offensive official okay old olive ongoing online open operational opposite optical optimal optimistic oral ordinary',
  'organic original outdoor outer outgoing oval overall overnight overseas overwhelming painful pale parallel parental partial',
  'particular passionate passive past patient peaceful peculiar penalty perfect permanent persistent personal pessimistic petty',
  'physical picturesque pink plain plastic pleasant polite poor popular portable positive possible potent powerful practical precious',
  'precise predictable pregnant premier premium present presidential pretty previous primary prime primitive principal prior private',
  'probable productive professional profitable profound progressive prominent prompt prone proper protective proud psychological public',
  'pure purple qualified quantitative quick quiet radial radical rainy rapid rare raw ready real realistic reasonable recent reckless',
  'red redundant regional regular related relative relevant reliable religious reluctant remarkable remote renewable rapid rapid',
  'repeated representative republican required residential resistant respectful responsible responsive restful restless retail rich',
  'ridiculous right rigid ripe risky roast roasted robotic robust rocky romantic rotten rough round royal rude rural sacred sad safe',
  'salty sandy sane satisfactory saturated scarce scared scary scenic scholarly scientific seasonal secret secure selective self',
  'senior sensitive separate serious severe shallow sharp sheer shiny shocked short shy sick side silent silly similar simple sincere',
  'single skilled skinny slender slight slim slippery slow small smart smooth snowy sober social soft solar sole solid solitary',
  'soluble sore sorry sour southern spare sparkling spatial special specific spicy splendid spontaneous spotty square stable stale',
  'standard stark static steady steadily steep sterile sticky stiff still stingy stony stormy straight strange strategic strict',
  'strong stubborn stuck stunning stupid sturdy stylish subjective subsequent subtle suburban successful sudden sufficient suitable',
  'sunny super superb superficial superior supportive supreme sure surgical surprising suspicious sustainable sweet swift swollen',
  'sympathetic systematic tacit tactical tall tame tangled tan tasty technical teenage tender tense terminal terrible terrific thank',
  'thankful thick thin thirsty thorough thoughtful tidy tight tiny tired tiresome tolerant top topical tough toxic traditional tragic',
  'transparent trendy triangular tricky trivial tropical true trusty tubular typical ugly ultimate unable unaware unbearable uncertain',
  'uncomfortable uncommon unconscious unfair unfamiliar unfortunate unhappy uniform unique united universal unjust unknown unlikely',
  'unlucky unnecessary unpleasant unpredictable unreal unreasonable unreliable unsafe unstable unusual upper upright upset upstairs',
  'urban urgent useful useless usual vague valid valuable variable vast vegetarian verbal vertical viable vibrant vicious violent',
  'virtual visible visual vital vivid vocal volatile voluntary vulnerable warm wary wasteful watery wavy weak wealthy weary weekly',
  'weird welcome wet white whole wholesome wide widespread wild willing windy wise witty wonderful wooden woollen woolly workable',
  'worldly worried worse worst worth worthy wounded woven wretched wrong yearly young youthful zero',

  // Extra irregular/common inflections & minimal-pair words
  'cats dogs bats hats mats rats sits sets sats bets lets gets pets wets nets mets nuts cuts puts guts huts ruts',
  'bags tags rags wags lags begs legs kegs pegs digs figs gigs jigs pigs rigs wigs bogs cogs dogs fogs hogs jogs logs',
  'bans cans fans mans pans rans tans vans bins dins fins pins sins tins wins buns guns nuns puns runs suns',
  'caps gaps laps maps naps raps saps taps dips hips lips nips pips rips sips tips zips cops hops mops pops tops',
  'bad bed bid bud dad did dud fad fed hid kid lid mad mid mud nod pad pod rad red rid rod sad sod tad',
  'car far jar mar par tar war bar ear oar for nor fur sir her per',
  'thin think thank tank sank bank rank sink link pink wink rink mint hint tint',
  'sent send lend mend tend bend fend vend rent vent dent gent tent pent went',
  'week weak peek peak seek leak beak meat meet beet feet feel peel reel heel',
  'hear here wear were where hair hare fair fare pair pare stair stare mail male sail sale tail tale',
  'plain plane rain reign vain vein main mane pain pane wait weight waste waist',
  'piece peace brake break steel steal heal heel allowed aloud passed past board bored course coarse',
  'lose loose chose choose quiet quite quit dairy diary desert dessert weather whether breath breathe',
  'advise advice affect effect accept except cloth clothe bath bathe thorough through tough taught',
  'word work warm worm form from calm clam salt slit slot slap slip slow flow glow blow',
  'cars bars jars wars stars scars trees bees fees sees knees days ways pays says bays rays',
  'guys toys boys joys keys eyes lies ties dies pies lines mines wines dines fines pines vines',
  'books looks cooks hooks rocks locks socks docks works words worlds roads loads toads goals coals',
  'gives lives saves waves caves paves moves loves doves notes votes coats boats goats',
  'things kings rings sings wings songs longs bones cones tones zones',
  'talks walks chalks marks parks barks darks starts parts carts tarts darts',
  'makes takes wakes baked cakes lakes rakes lakes dates gates hates mates rates',
  'goes does toes woes shoes clues blues glues views news',
  'hell well ill shed wed heed',
  'kyoto melbourne sydney clara cedar',
];

const COMMON_ENGLISH_WORDS: Set<string> = new Set();
for (const chunk of RAW_WORDS) {
  for (const token of chunk.split(/\s+/)) {
    const clean = token.trim().toLowerCase();
    if (clean) COMMON_ENGLISH_WORDS.add(clean);
  }
}

// Closed-class / non-inflectable words where naive suffix stripping (-s, -ed, -ing)
// would falsely classify typos like "thes" or "ands" as real English words.
const NON_INFLECTABLE = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'for', 'yet', 'so', 'if', 'as', 'at', 'by',
  'in', 'of', 'on', 'to', 'up', 'us', 'we', 'he', 'me', 'be', 'do', 'go', 'no', 'my', 'it',
  'is', 'am', 'are', 'was', 'were', 'been', 'being', 'has', 'had', 'have', 'did', 'not',
  'you', 'she', 'him', 'her', 'his', 'its', 'our', 'who', 'why', 'how', 'now', 'all', 'any',
  'too', 'off', 'out', 'yes', 'this', 'that', 'these', 'those', 'there', 'here', 'their',
  'what', 'which', 'whom', 'whose', 'when', 'where', 'while', 'from', 'with', 'than', 'then',
  'also', 'only', 'even', 'just', 'very', 'much', 'more', 'most', 'many', 'some', 'such',
  'each', 'every', 'both', 'into', 'onto', 'upon', 'ever', 'still', 'again', 'soon', 'once',
  'will', 'would', 'shall', 'should', 'could', 'might', 'must', 'may', 'cannot', 'because',
  'though', 'although', 'unless', 'until', 'since', 'before', 'after', 'during', 'about',
  'above', 'below', 'over', 'under', 'across', 'between', 'among', 'against', 'toward',
  'without', 'within', 'however', 'therefore', 'moreover', 'meanwhile', 'instead', 'perhaps',
]);

function hasSafeBase(stem: string): boolean {
  return stem.length >= 2 && COMMON_ENGLISH_WORDS.has(stem) && !NON_INFLECTABLE.has(stem);
}

/**
 * Returns true when `word` is recognized as a valid English word in our offline lexicon
 * (or a regular inflection of a known content word).
 */
export function isRealEnglishWord(word: string): boolean {
  const clean = word.trim().toLowerCase().replace(/[’‘`]/g, "'");
  if (!clean) return false;
  if (COMMON_ENGLISH_WORDS.has(clean)) return true;

  // Apostrophe contractions are never checked via suffix stripping.
  if (clean.includes("'")) return false;

  if (clean.length < 4) return false;

  // Regular plural / 3rd-person singular: -s, -es, -ies
  if (clean.endsWith('ies') && clean.length >= 5) {
    if (hasSafeBase(`${clean.slice(0, -3)}y`)) return true;
  }
  if (clean.endsWith('es') && clean.length >= 5) {
    const stem = clean.slice(0, -2);
    if (
      hasSafeBase(stem) &&
      (stem.endsWith('s') ||
        stem.endsWith('x') ||
        stem.endsWith('z') ||
        stem.endsWith('ch') ||
        stem.endsWith('sh') ||
        stem.endsWith('o'))
    ) {
      return true;
    }
  }
  if (clean.endsWith('s') && !clean.endsWith('ss')) {
    const stem = clean.slice(0, -1);
    if (hasSafeBase(stem) && stem.length >= 3) return true;
  }

  // Regular past tense / participle: -ed, -ied, -d
  if (clean.endsWith('ied') && clean.length >= 5) {
    if (hasSafeBase(`${clean.slice(0, -3)}y`)) return true;
  }
  if (clean.endsWith('ed') && clean.length >= 5) {
    const stem = clean.slice(0, -2);
    if (hasSafeBase(stem) && stem.length >= 3) return true;
    if (hasSafeBase(`${stem}e`) && stem.length >= 3) return true;
    if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
      if (hasSafeBase(stem.slice(0, -1))) return true;
    }
  }

  // Progressive / gerund: -ing
  if (clean.endsWith('ing') && clean.length >= 6) {
    const stem = clean.slice(0, -3);
    if (hasSafeBase(stem) && stem.length >= 3) return true;
    if (hasSafeBase(`${stem}e`) && stem.length >= 3) return true;
    if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
      if (hasSafeBase(stem.slice(0, -1))) return true;
    }
  }

  // Adverb: -ly, -ily
  if (clean.endsWith('ily') && clean.length >= 6) {
    if (hasSafeBase(`${clean.slice(0, -3)}y`)) return true;
  }
  if (clean.endsWith('ly') && clean.length >= 5) {
    if (hasSafeBase(clean.slice(0, -2))) return true;
  }

  // Comparative / superlative: -er, -est
  if (clean.endsWith('er') && clean.length >= 5) {
    const stem = clean.slice(0, -2);
    if (hasSafeBase(stem) || hasSafeBase(`${stem}e`)) return true;
  }
  if (clean.endsWith('est') && clean.length >= 6) {
    const stem = clean.slice(0, -3);
    if (hasSafeBase(stem) || hasSafeBase(`${stem}e`)) return true;
  }

  return false;
}
