const graham =
  '<a href="https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf">David Graham’s introduction to utility theory</a>'
const maria = '<a href="https://mariashowalter.com/">Maria Showalter’s portfolio</a>'
export const stories = {
  studio: [
    [
      'A character small enough to miss',
      'I wanted the hill to introduce me before anyone reached my bio. In my first sketch, a tiny crew looked after the grass. The one I kept looking at was taking a break.',
      [
        [
          'first',
          'A pencil study of Oat, Clod, Peel and the Porters',
          'An early AI-assisted sketch. Oat holds up a blade of grass. Clod has already sat down.',
        ],
      ],
    ],
    [
      'How short is too short?',
      'I started with blobs, then gave them elbows and knees so a pose could carry the joke. I kept coming back to the proportions of Nyota and <a href="https://www.popmart.com/us/collection/hirono">Hirono</a> figures. I tried a round hood, a big head and much smaller shoes. Now I could tell what a character was doing from across the hill.',
      [
        [
          'ogg',
          'A blue figure looking down at its toes',
          'A bend at the waist made this one look curious.',
        ],
        [
          'mump',
          'A short orange figure in a bear hood',
          'The hood takes up half the height of the character.',
        ],
        [
          'denim',
          'An early character in shades with a shoulder bag',
          'An early outfit test with sunglasses and a shoulder bag.',
        ],
      ],
      'trio',
    ],
    [
      'I actually wear that jacket',
      'Most days I’m in a Taiga Takahashi denim jacket and jeans. So I started there. I tried different cuffs, eyelids and proportions before settling on wide jeans that break over the boots. The earrings went. I don’t have any.',
      [
        [
          'tall',
          'Tall denim figure with round eyes',
          'The longer legs left less room for the face.',
        ],
        [
          'squint',
          'The same figure with lowered eyelids',
          'A little too suspicious for someone saying hi.',
        ],
        [
          'short',
          'Short denim figure with open eyes',
          'An early test of the proportions. The sideways glance stuck.',
        ],
      ],
      'trio',
    ],
    [
      'Six residents, two Nikos',
      'One Niko wears my denim. The other is in my Muay Thai kit. Ask him about switch kicks. Boh Boh is my calico. She walks across my keyboard when she wants pets. Yuzu, my tabby, likes to announce dinner an hour early. Mitzi is my fiancée’s favorite villager, and the little squirrel with the computer is my tech side.',
      [
        [
          'cast',
          'Two rows of the six residents in the same pose, on the hill and in Studio',
          'I lined up the hill models above the Studio versions at the same scale. Look at the height of the cats’ ears next to my head.',
        ],
      ],
    ],
    [
      'A dressing room on a phone',
      'My first editor lived in a little card. By the time I got to shoes, I couldn’t see the feet. I wanted the instant feedback of changing a part in <a href="https://www.spore.com/">Spore</a>. Now the controls scroll under a preview that moves in for a closer look. Drag to turn the character and see where the glasses meet the ears.',
      [
        [
          'early',
          'Early phone maker in a floating card',
          'First working draft. Making room for the editor meant shrinking the figure.',
        ],
        [
          'studio390',
          'Boh Boh trying pink heart frames in the phone editor',
          'Try a pair of frames, then slide Fit to move them up or down.',
        ],
      ],
      'double phones',
    ],
    [
      'Four screens on paper',
      'I sketched the decisions separately before building this version. Trying on a jacket is easy to undo. Putting a character on somebody else’s screen deserves its own question.',
      [
        [
          'wire01',
          'Editor wireframe showing the figure on the left',
          'Look and shape stay next to a big preview.',
        ],
        [
          'wire02',
          'Personality wireframe with a replay control',
          'Replay the same encounter after changing a trait.',
        ],
        [
          'wire03',
          'Sharing wireframe with a separate confirmation',
          'Make the audience and departure time clear before release.',
        ],
        [
          'wire04',
          'Capacity wireframe showing a departure time',
          'When the hill fills up, say when to check back.',
        ],
      ],
      'double',
    ],
    [
      'One butterfly, two reactions',
      'I borrowed the idea of replaying a gesture from a <a href="https://threejs.org/examples/webgl_animation_skinning_morph.html">Three.js animation study</a>. Then I used ' +
        graham +
        ' to let the guest choose. Each possible action gets a score. Fatigue can favor a rest, the current goal gets a small lead and recent moves get a penalty.',
      [
        [
          'watch',
          'Pip tilting his head toward a butterfly',
          'In this early test, Pip has high curiosity but little energy or bravery. He watches the butterfly.',
        ],
        [
          'jump',
          'The same Pip airborne with a butterfly beside his head',
          'I left his appearance and curiosity alone and turned up his energy and bravery. Now he jumps.',
        ],
      ],
    ],
    [
      'A pair of star frames',
      'Imagine you’ve got the outfit just right. You type “Give me star frames.” I wanted that to mean one change. The model picks from the same parts you can choose by hand. Studio checks the request against the current character, shows what changed and lets you undo the whole edit in one step.',
      [
        [
          'suggestion',
          'Muay Thai Niko wearing orange star frames, with the accessory selected and the change shown below',
          'A scripted test of the editor. The glasses change. The gloves, shorts and stance stay put.',
        ],
      ],
    ],
    [
      'Who gets to meet Nori?',
      'I wanted to try a character on my hill before putting her on anyone else’s. Save keeps Nori in this tab. When I turn on Public, the button changes to Share. That gives her a day on the hill. If I change her outfit, the clock keeps ticking.',
      [
        [
          'share390',
          'Nori in the phone editor with Public selected and a 24-hour audience notice',
          'Here I’ve switched on Public. Nori stays private until I press Share.',
        ],
        [
          'arrival390',
          'The new guest on the phone hill offering owner controls',
          'Once the server saves a spot, Nori says hello. I can still edit her or bring her home.',
        ],
      ],
      'double phones',
    ],
    [
      'Room for three',
      'Try fitting six residents, a bench and three visitors on a phone. That last patch of empty grass matters. I cap shared guests at three and give each browser one spot. When two people ask for the last one at once, the server checks for room and saves the recipe in one transaction.',
      [
        [
          'friend1440',
          'Nori on the hillside in an independent desktop browser',
          'I closed the first browser and opened a second. Nori was still there, this time without my editing controls.',
        ],
        [
          'capacity',
          'A full hillside with guests between the regular figures',
          'A local test with all three spots taken. Each figure needs enough clear space to tap.',
        ],
      ],
    ],
  ],
  coach: [
    [
      'One week, three sports',
      'I used to pull workouts from apps and spreadsheets I found online. They were easy to start and hard to change. If I moved a heavy leg day, I wanted to see where that left my runs and Muay Thai sessions. I built one calendar for all three. I use it every day.',
      [['coach-week', 'Sample calendar with strength sessions, four runs and two Muay Thai classes', 'An example week. Thursday’s run sits between a double session and a day of lifting.']],
    ],
    [
      'Log a set without a signal',
      'I built the app in SvelteKit and TypeScript, with PostgreSQL behind it. A set can start its life right on my phone. If I’m offline, the browser keeps it in IndexedDB and sends it when I reconnect. Each entry gets an ID so a retry can’t count the same set twice.',
      [['coach-sync', 'A workout log travels from a phone to a queue and is saved once', 'The set is recorded locally first. It can wait for a connection.']],
    ],
    [
      'A change I actually made',
      'One week my legs were tired from the sessions I’d already done. I asked the coach to take some load off. It suggested cutting sets and dropping the weight. I could see what would change and decide whether to accept it. That’s the flexibility I was missing in a spreadsheet.',
      [['coach-change', 'An example request to ease off training and a proposal for fewer sets and lower weights', 'A sketch of the exchange. The coach proposes an edit and I decide what goes on the calendar.']],
    ],
  ],
  home: [
    [
      'The light came first',
      'I started with the time of day. I made a room where you could move the sun and a train window where you could drag the East Bay past you. I liked watching the second one go by. What I wanted to keep was the shape of the horizon.',
      [
        [
          'aperture',
          'A low pool of water and an ellipse of afternoon light in a curved room',
          'Aperture. The light changes as you drag across the room.',
        ],
        [
          'westbound',
          'Late sun seen through a moving train window',
          'Westbound. The poles pass quickly while the hills barely move.',
        ],
      ],
    ],
    [
      'An opening in the hills',
      'I tried putting a doorway on the horizon. It made me want to click through to somewhere else before I’d even read the page. I kept the uneven hills and started looking for a way to play right where you land.',
      [
        [
          'arch',
          'A stone arch framing a blue sky on a grassy ridge',
          'An early homepage study. The brightest patch of sky is inside the arch.',
        ],
      ],
    ],
    [
      'Growing my name',
      'I covered the letters in individual blades of grass. I modeled my cats, put one to sleep on the letters and let the other wander underneath. At the bottom of the page, my email floated on a postcard in a koi pond. I liked all three ideas. Together they made it hard to know where to look.',
      [
        [
          'pond-desktop',
          'Grassy lettering with two modeled cats',
          'The cats had their own fur, shadows and places to nap. My role ended up in a corner.',
        ],
        [
          'pond-desktop-contact',
          'An early contact postcard floating in a koi pond',
          'Water, fish and a postcard introduced a whole new scene just to show an email address.',
        ],
      ],
    ],
    [
      'One meadow',
      'I brought the role under my name and traded the pond for more grass. A flower planted at the top could grow again at the bottom. I darkened the grass around the links so the footer could live inside the scene.',
      [
        [
          'grass-desktop',
          'Flowering letters and an italic Software engineer button',
          'The full name became the interaction. The role sent a handful of seeds up into it.',
        ],
        [
          'grass-desktop-contact',
          'White links on a darkening strip of wildflowers',
          'The address gets the clearing. GitHub, LinkedIn and Back to top sit right in the grass.',
        ],
      ],
    ],
    [
      'A still hand counts',
      'When I stopped moving the mouse, the grass felt choppy. The shader now keeps track of contact separately from movement. The trail has a short memory. The blades under your finger stay bent for as long as you hold still. I also let the browser take vertical swipes so you can scroll straight through the scene.',
      [
        [
          'brush',
          'Successive frames of grass, flowers and petals after a press',
          'Frames from the lettering experiment. The petals disperse and the flower stays. You can still try this version in <a href="/playground/grass-letters" data-experiment="letters">Grass Letters</a>.',
        ],
      ],
    ],
    [
      'Putting the words back on the grid',
      'I wanted my name and role to read together. I drew two crossing slopes under a small block of type. The generous left edge on ' +
        maria +
        ' helped me decide where to start. I tried a serif and a stacked sans, then put my name on one line in the same sans as the logo.',
      [
        [
          'serif',
          'Serif name on the left over the two open slopes',
          'The serif version gave the landscape room, but my name changed voices between the header and the hero.',
        ],
        [
          'grid',
          'Sans name and page header with the working column overlay',
          'The guides I used to check the alignment. Twelve columns become eight and then four. The hills ignore the margins.',
        ],
      ],
    ],
    [
      'Leave some open grass',
      'I kept the crest low enough to leave room for the swallows. Then I added grass you can brush aside, a record player, a ball and six residents. Planting flowers was the tricky part. The first ones towered over the wildflowers. I brought them down to the same scale so you could fill in the gaps.',
      [
        [
          'sans',
          'One-line sans hillside before the residents arrived',
          'The early landscape. At this point the ridge had a few flowers and no residents.',
        ],
        [
          'home',
          'Niko in denim on the left, five other residents, a bench and a record player on one hillside',
          'The same width today. You can meet the residents, put on a record or roll the ball.',
        ],
      ],
    ],
    [
      'A hello that waits',
      'My character used to wander off while his hello was still on screen. Now I wait on the left for you to say hello. On a phone, the words move up into the sky so they leave room to tap the cast.',
      [
        [
          'sans390',
          'The first phone composition with only the grass',
          'Before the characters, at 390 pixels.',
        ],
        [
          'firsthello',
          'An early guest-free phone hillside with the first character lineup',
          'First placement test. Each resident needs a spot you can reach.',
        ],
        [
          'landing390',
          'The finished opening on a phone',
          'The finished greeting. Each tap advances one thought. You can also choose someone else.',
        ],
      ],
      'trio phones',
    ],
    [
      'The window opens in place',
      'I liked how the index on <a href="https://mariashowalter.com/playground/">Maria’s Playground</a> lets you browse by name. Here the names jump to previews. Open one to try the experiment, then go Back to your spot. Loading a still first keeps two extra 3D scenes out of the way while you scroll.',
      [
        [
          'playground1440',
          'Playground navigation and the first preview window',
          'The sticky list and the first experiment. Each playable piece also has its own address.',
        ],
      ],
    ],
    [
      'What the first frame missed',
      'An early 61-second test in desktop Chrome averaged 59.98 draws a second at 1440 × 900 on an M5 Pro. It missed the most obvious problem. On refresh the grass appeared first, then everyone popped in at once. Now a still of the populated hill stays up until the live scene has drawn its first complete frame. I check the handoff on reload at desktop and phone sizes.',
      [
        [
          'landing320',
          'Homepage at the narrowest tested width',
          'The compact header and one-line name at 320 pixels.',
        ],
        [
          'contact390',
          'The finished Contact page at phone width',
          'A visitor can reach the email and the links without starting the 3D scene.',
        ],
      ],
      'double phones',
    ],
  ],
}
