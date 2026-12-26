/**
 * What Bestie may take from an own activity (spec 2026-12-26-own-activities): one activity, one Dubai area, and whether
 * she was with someone. Everything else she typed, such as names, venues and health, never leaves her entry.
 * Plain word matching against the lists below. No AI, and nothing is sent anywhere. Pure: no I/O.
 *
 * To add an activity: a key (stored, so never rename it), the phrase for "Ideas from Members", its words, and the
 * Catalogue slugs it honestly equals, if any. Padel is not a gym class. Nothing about health, treatment or religion, and no word
 * that often means one of those (a cycle, an episode, a course, breathing).
 */
import { AREA_CENTRES, AREA_SHORT } from './areas.ts'

export interface Activity { key: string; phrase: string; words: readonly string[]; slugs: readonly string[] }
export interface PickedOut { activity: string | null; area: string | null; withSomeone: boolean }

/** key | phrase | words, comma separated | Catalogue slugs, comma separated */
const LIST = `
padel | Play padel | padel, paddle tennis
tennis | Play tennis | tennis
badminton | Play badminton | badminton
squash | Play squash | squash
pickleball | Play pickleball | pickleball
tabletennis | Play table tennis | table tennis, ping pong
football | Play football | football, soccer
basketball | Play basketball | basketball
volleyball | Play volleyball | volleyball, beach volleyball
netball | Play netball | netball
cricket | Play cricket | cricket
golf | Play golf | golf, driving range
minigolf | Play mini golf | mini golf
bowling | Go bowling | bowling
run | Go for a run | run, ran, running, jog, jogged, jogging
runclub | Join a run club | run club, running club | runclub
walk | Go for a walk | walk, walked, walking, stroll, strolled, steps | walk,quickwalk,parkwalk,waterstroll
mallwalk | Walk around a mall | mall walk, walked the mall, walk around the mall | mallwalk
beachwalk | Walk on the beach | beach walk, walk on the beach | waterstroll
hike | Go for a hike | hike, hiked, hiking
climb | Go climbing | climbing, bouldering, climbing wall
cycle | Go cycling | cycling, cycled, bike ride, biking
spin | Do a spin class | spin class, spinning, spin
swim | Go for a swim | swim, swam, swimming, laps | swim
aquaaerobics | Do an aqua class | aqua aerobics, aqua class, aquafit
paddleboard | Go paddleboarding | paddleboarding, paddleboard, paddle boarding, paddle board
kayak | Go kayaking | kayaking, kayak, kayaked
surf | Go surfing | surfing, surfed, surf
kitesurf | Go kitesurfing | kitesurfing, kite surfing
snorkel | Go snorkelling | snorkelling, snorkeling, snorkel
dive | Go diving | scuba diving, scuba, diving
sail | Go sailing | sailing
rowing | Do a rowing session | rowing
gym | Go to the gym | gym, workout, worked out, work out
strength | Do strength training | strength training, strength class, weights, weight training, weight lifting, lifted weights | strength,homestrength
outdoorgym | Use an outdoor gym | outdoor gym | outdoorgym
hiit | Do a HIIT class | hiit, circuit training, circuits, bootcamp, boot camp
crossfit | Do CrossFit | crossfit
hotclass | Do a hot workout class | hot class, hot workout | hotclass
barre | Do a barre class | barre
yoga | Do a yoga class | yoga, vinyasa, hatha, ashtanga | yoga,yogahome,restyoga
hotyoga | Do a hot yoga class | hot yoga, bikram | yoga,hotclass
yinyoga | Do a yin yoga class | yin yoga, restorative yoga | restyoga
aerialyoga | Try aerial yoga | aerial yoga
pilates | Do a Pilates class | pilates, mat pilates | matpilates
reformer | Do reformer Pilates | reformer, reformer pilates | reformer
stretch | Have a good stretch | stretch, stretched, stretching | stretch,bedstretch,deskstretch
taichi | Do tai chi | tai chi, qigong | taichi
dance | Dance | dance, danced, dancing | dance
danceclass | Take a dance class | dance class, zumba, salsa, bachata, ballet, hip hop class
boxing | Do a boxing class | boxing, kickboxing, muay thai
martialarts | Train in martial arts | martial arts, jiu jitsu, bjj, karate, taekwondo, judo, self defence, self defense
gymnastics | Do gymnastics | gymnastics
trampoline | Go trampolining | trampoline, trampolining, trampoline park
skating | Go skating | skating, roller skating, ice skating, rollerblading
skateboard | Go skateboarding | skateboarding
ski | Go skiing | skiing, snowboarding
horseriding | Go horse riding | horse riding, horseback riding
skipping | Skip with a rope | skipping rope, jump rope
stairs | Take the stairs | took the stairs, stairs
playkids | Play outside with children | played with the kids, playground, played with my kids
dogwalk | Walk a dog | dog walk, walked the dog, walked my dog
beach | Spend time at the beach | beach, beach day
pool | Spend time by the pool | pool, pool day
picnic | Have a picnic | picnic
park | Spend time in a park | park
desert | Spend time in the desert | desert, dunes
camping | Go camping | camping, camped
garden | Visit a garden | botanical garden, miracle garden
breakfast | Have a good breakfast | breakfast
brunch | Have a slow brunch | brunch | brunch
lunch | Have a good lunch | lunch | lunch
dinner | Have a good dinner | dinner, supper
coffee | Have a coffee | coffee, latte, cappuccino, flat white, espresso, karak, cafe | coffeebreak
tea | Have a cup of tea | tea, chai, high tea, afternoon tea | coffeebreak
matcha | Have a matcha | matcha | smoothiehome,juice
smoothie | Have a smoothie | smoothie, protein shake | smoothiehome
juice | Have a fresh juice | juice, green juice | juice
oats | Have oats | oats, overnight oats, porridge, oatmeal | oats
eggs | Make eggs | eggs, omelette, omelet, shakshuka | fridge
yoghurt | Have a yoghurt bowl | yoghurt, yogurt, yoghurt bowl, yogurt bowl | yoghurtbowl
acai | Have an acai bowl | acai, acai bowl
granola | Have granola | granola, muesli
toast | Have something on toast | toast, avocado toast | toast
fruit | Eat some fruit | fruit, watermelon, mango | waterfruit
salad | Have a salad | salad
soup | Have a warm soup | soup
lentilsoup | Make lentil soup | lentil soup, dal, daal | lentilsoup
pokebowl | Have a poke or grain bowl | poke bowl, grain bowl, buddha bowl | bowl
salmon | Have salmon | salmon, glow bowl | glowbowl
mezze | Share a mezze plate | mezze, hummus | mezze
sushi | Have sushi | sushi
seafood | Have seafood | seafood, grilled fish
barbecue | Have a barbecue | barbecue, bbq
sandwich | Have a sandwich | sandwich
pasta | Have pasta | pasta
curry | Have a curry | curry, biryani
dessert | Enjoy a dessert | dessert, ice cream, gelato, cake
cook | Cook something at home | cooked, cooking, cook, home cooked meal, homemade meal
mealprep | Prepare meals for the week | meal prep, meal prepped, batch cooking
bake | Bake something | baked, baking, bake
cookingclass | Take a cooking class | cooking class
newrecipe | Try a new recipe | new recipe
farmersmarket | Visit a farmers market | farmers market, ripe market
foodhall | Try a food hall | food hall, food truck
read | Read a few pages | read, reading, my book, a book, good book, novel, chapter | book
audiobook | Listen to an audiobook | audiobook
library | Visit a library | library
bookshop | Browse a bookshop | bookshop, bookstore
podcast | Listen to a podcast | podcast | podcast
teafortwo | Listen to Tea for Two | tea for two | teafortwo,teafortwoclip
music | Listen to music | listened to music, music, playlist
journal | Write in a journal | journal, journalled, journaled, journaling, journalling | journal
gratitude | Write down what you are grateful for | gratitude, gratitude list
letter | Write a letter | wrote a letter | letter
creativewriting | Write something creative | creative writing, poetry, wrote a poem
meditate | Meditate | meditate, meditated, meditation
bodyscan | Do a body scan | guided body scan, body scan meditation | bodyscan
breathwork | Do some breathwork | breathwork, breathing exercises | legsup
soundbath | Go to a sound bath | sound bath, sound healing | soundbath
nap | Take a nap | nap, napped
earlynight | Have an early night | early night, slept early
sleepin | Sleep in | slept in, lie in
bath | Take a long bath | bath, bubble bath, ran a bath
skincare | Do a skincare routine | skincare, face mask, sheet mask
facial | Have a facial | facial
nails | Do your nails | nails, manicure, pedicure, mani pedi
hair | Have your hair done | hair, haircut, blow dry, blowout, hair mask, salon
massage | Have a massage | massage | massage
spa | Have a spa day | spa, spa day, hammam, moroccan bath | spaday
sauna | Go to the sauna | sauna, steam room | sauna
coldplunge | Take a cold plunge | cold plunge, ice bath | sauna
sunlight | Get some daylight | sunlight, daylight, sat outside, balcony | daylight
sunrise | Watch the sunrise | sunrise
sunset | Watch the sunset | sunset
stargaze | Look at the stars | stargazing, stars
tidy | Tidy a small corner | tidied, tidy, decluttered, declutter, wardrobe | tidy
clean | Clean your space | cleaned, cleaning
plants | Care for your plants | plants, gardening, watered my plants, repotted my plants
flowers | Buy yourself flowers | flowers, flower arranging
paint | Paint something | painted, painting, watercolour, watercolor
draw | Draw or sketch | drawing, sketched, sketching, colouring, coloring
pottery | Make pottery | pottery, ceramics
knit | Knit or crochet | knitted, knitting, crochet, crocheted, crocheting
sew | Sew something | sewing, sewed, embroidery
craft | Make something by hand | crafts, craft, scrapbook, scrapbooking
photography | Take photos | photography, took photos
instrument | Play an instrument | piano, guitar, violin
sing | Sing | sang, singing, choir
language | Practise a language | duolingo, arabic class, language class, french class, spanish class
onlinecourse | Take an online course | online course
puzzle | Do a puzzle | puzzle, jigsaw, crossword, sudoku, wordle
videogames | Play a video game | video game, video games, nintendo, playstation
film | Watch a film | film, movie, netflix
series | Watch an episode | watched an episode, tv show, tv series
cinema | Go to the cinema | cinema, movies
theatre | Go to the theatre | theatre, theater, opera, musical
concert | Go to a concert | concert, gig, live music
comedy | Go to a comedy show | comedy show, stand up comedy
museum | Visit a museum | museum
gallery | Visit a gallery | gallery, art gallery, exhibition | galleryfriend
artclass | Take an art class | art class
workshop | Join a workshop | workshop
shopping | Browse the shops | shopping, went shopping, mall
souk | Wander through a souk | souk
market | Visit a market | market, flea market
themepark | Go to a theme park | theme park, water park, waterpark
zoo | See some animals | zoo, aquarium
staycation | Take a staycation | staycation
roadtrip | Take a road trip | road trip, long drive
phonefree | Have time without your phone | phone free, digital detox, no phone
planweek | Plan your week | planned my week, vision board
solodate | Take yourself on a date | solo date
callfriend | Call a friend | called a friend, called my friend, call with a friend, voice note, voice noted | callfriend,reachout
callfamily | Call your family | called my mum, called my mom, called mum, called mom, called my dad, called my sister, called my brother, called my family, called my parents, facetimed | callfamily
message | Message someone you miss | messaged a friend, texted a friend | reachout
boardgames | Play board games | board games, board game, card game, card games, cards, chess, uno, backgammon | gamesfriend
gamenight | Have a game night | game night, trivia, quiz night, escape room
bookclub | Go to a book club | book club
networking | Go to a networking event | networking
meetup | Go to a meet-up | meetup, meet up, community event
volunteer | Volunteer | volunteered, volunteering
party | Go to a celebration | party, birthday, baby shower, bridal shower
wedding | Go to a wedding | wedding
datenight | Have a date night | date night
familytime | Spend time with family | family time, time with my family, visited my parents, visited family
kidstime | Spend time with your children | time with my kids, time with the kids, bedtime story
friendstime | Spend time with friends | hung out, hanging out, hang out, catch up, caught up, girls night, sleepover
neighbour | See a neighbour | neighbour, neighbor
coworking | Work beside a friend | coworking, co working, worked from a cafe | sidebyside
swap | Swap clothes or books | clothes swap, book swap | swapfriend
`

export const ACTIVITIES: readonly Activity[] = LIST.trim().split('\n').map((line) => {
  const [key, phrase, words, slugs = ''] = line.split('|').map((x) => x.trim())
  const list = (x: string) => x.split(',').map((w) => w.trim()).filter(Boolean)
  return { key, phrase, words: list(words), slugs: list(slugs) }
})

/** Everyday phrases that hold one of our words but mean something else. Taken out before looking. */
const NOT_THESE = [
  'ran errands', 'run errands', 'running errands', 'ran an errand', 'ran late', 'running late', 'ran out', 'run out', 'running out',
  'ran into', 'run into', 'walked out', 'walk out', 'walk in clinic', 'walk in wardrobe', 'worked late', 'crash course', 'main course', 'of course', 'car park', 'parking',
  'ran a fever', 'ran a temperature', 'running a fever', 'running a temperature', 'teeth cleaned', 'hair removal', 'hair loss',
  'boxing day', 'ran a meeting', 'ran the meeting', 'ran a workshop', 'teeth cleaning', 'dental cleaning', 'froze my eggs', 'eggs frozen', 'freezing my eggs', 'drawing blood', 'stretch marks',
  'stock market', 'supermarket', 'super market', 'cover letter', 'wrap up', 'cleaning lady',
]

/** Lower case, no accents, single spaces, a space at each end: a whole word is then ` word `. */
const flat = (t: string) => ` ${t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/** The first of `names` in the text; where two start together, the longest. */
function firstOf<T>(text: string, names: readonly (readonly [string, T])[]): T | null {
  let best: { at: number; length: number; value: T } | null = null
  for (const [name, value] of names) {
    const at = text.indexOf(` ${name} `)
    if (at < 0) continue
    if (!best || at < best.at || (at === best.at && name.length > best.length)) best = { at, length: name.length, value }
  }
  return best && best.value
}

const WORDS = ACTIVITIES.flatMap((a) => a.words.map((w) => [flat(w).trim(), a.key] as const))

/** What people call an area when it is not its full name. The compound areas are spelled out here, never split. */
const NICKNAMES: Partial<Record<keyof typeof AREA_CENTRES, string[]>> = {
  'Al Wasl / City Walk': ['al wasl', 'city walk'],
  'Downtown Dubai': ['downtown'],
  'Dubai Marina': ['the marina', 'in marina', 'at marina'], // Marina is a name too
  'Dubai Hills Estate': ['dubai hills'],
  'Dubai Creek Harbour': ['creek harbour'],
  'Dubai Silicon Oasis': ['silicon oasis'],
  'Palm Jumeirah': ['the palm'],
  'The Greens & The Views': ['the greens', 'in the views', 'at the views'],
  'The Springs / Meadows / Lakes': ['the springs', 'the meadows', 'the lakes'],
}
const AREAS = (Object.keys(AREA_CENTRES) as (keyof typeof AREA_CENTRES)[]).flatMap((area) =>
  [...new Set([area.replace(/\s*\([^)]*\)/, ''), AREA_SHORT[area], ...(NICKNAMES[area] ?? [])].map((n) => flat(n).trim()))].map((n) => [n, area as string] as const))

/** Where, not what: these count only when she names nothing she did. */
const PLACES = new Set([...['park', 'beach', 'pool', 'desert', 'garden', 'market'].flatMap((k) => ACTIVITIES.find((a) => a.key === k)!.words), 'mall'].map((w) => flat(w).trim()))
const DONE = WORDS.filter(([w]) => !PLACES.has(w))
/** What is there to be watched. "Watched tennis" is not tennis. */
const WATCHED = new Set(['film', 'series', 'cinema', 'theatre', 'concert', 'comedy', 'sunset', 'sunrise', 'stargaze'])

export function pickOut(words: string): PickedOut {
  const whole = flat(words)
  let activity: string | null = null, place: string | null = null
  // One thing at a time, so "padel, skipped lunch" is still padel. The first she did wins.
  for (const part of words.split(/[,;.!?\n]+|\b(?:then|and|but)\b/i)) {
    let text = flat(part)
    for (const phrase of NOT_THESE) text = text.split(` ${phrase} `).join(' . ')
    if (/ (missed|skipped|cancelled|canceled) /.test(text)) continue
    const seen = (from: typeof WORDS) => firstOf(text, / (watched|watching) /.test(text) ? from.filter(([, key]) => WATCHED.has(key)) : from)
    activity ??= seen(DONE)
    place ??= seen(WORDS)
  }
  return { activity: activity ?? place, area: firstOf(whole, AREAS), withSomeone: / (with|met) /.test(whole) }
}

const BY_KEY = new Map(ACTIVITIES.map((a) => [a.key, a]))
/** The Catalogue items an activity equals. None for a key that has since left the list. */
export const slugsOf = (key: string | null): readonly string[] => (key ? BY_KEY.get(key)?.slugs ?? [] : [])
