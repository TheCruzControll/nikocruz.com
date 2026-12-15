const graham =
  '<a href="https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf">David Graham’s introduction to utility theory</a>'
const maria = '<a href="https://mariashowalter.com/">Maria Showalter’s portfolio</a>'
export const stories = {
  studio: [
    [
      'A character small enough to miss',
      'I wanted the hills to tell you something about me before you reached my bio. My first idea was to give the grass a maintenance crew. I liked the guy taking a break more than the ones doing the work.',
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
          'The hood gave me a bigger silhouette to play with.',
        ],
        [
          'denim',
          'An early character in shades with a shoulder bag',
          'The first wardrobe test. I liked the bag, but I missed the eyes.',
        ],
      ],
      'trio',
    ],
    [
      'I actually wear that jacket',
      'I put the little guy in my raw denim, right down to the turned cuffs and the keys. I tried changing just the eyelids, then shortened the body and put the wide eyes back. For the greeting I turned his eyes toward you and took out the earrings. I don’t have any.',
      [
        ['tall', 'Tall denim figure with round eyes', 'The longer legs left less room for the face.'],
        [
          'squint',
          'The same figure with lowered eyelids',
          'A little too suspicious for someone saying hi.',
        ],
        [
          'short',
          'Short denim figure with open eyes',
          'This is the build I kept. The sideways glance stayed in the family.',
        ],
      ],
      'trio',
    ],
    [
      'Seven ways to say hi',
      'Running, DJing and Muay Thai each gave me a silhouette. My computer science side needed a laptop. Boh Boh and Yuzu already knew how they wanted to pose. I gave the runner the whole ridge and let everyone else make much smaller movements.',
      [
        [
          'cast',
          'Seven figures in a Blender lineup including the laptop and both cats',
          'The cast in one render. A head nod, a glance across the screen and the occasional paw wash are enough at this scale.',
        ],
      ],
    ],
    [
      'A dressing room on a phone',
      'The first maker sat inside a little card. By the time I got to the outfit, I was running out of screen. I wanted the immediacy of changing a part in <a href="https://www.spore.com/">Spore</a>. I gave the preview its own space and put the controls in a scrolling tray. Drag to turn the figure. Each tab changes a single part, right down to the boots.',
      [
        [
          'early',
          'Early phone maker in a floating card',
          'First working draft. Making room for the editor meant shrinking the figure.',
        ],
        [
          'studio390',
          'The phone editor with Yuzu wearing the track kit',
          'The new editor keeps the figure in sight while you try parts from any of the seven outfits.',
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
      'The same butterfly',
      'I borrowed the idea of replaying a gesture from a <a href="https://threejs.org/examples/webgl_animation_skinning_morph.html">Three.js animation study</a>. Then I used ' +
        graham +
        ' to let the guest choose. Each possible action gets a score. Fatigue can favor a rest, the current goal gets a small lead and recent moves get a penalty.',
      [
        [
          'watch',
          'Pip tilting his head toward a butterfly',
          'I set curiosity to 85, energy and bravery to 10. Pip watches. A swallow makes him duck.',
        ],
        [
          'jump',
          'The same Pip airborne with a butterfly beside his head',
          'Same face, clothes and curiosity. At 95 energy and bravery he jumps. He’ll try to follow the swallow, too.',
        ],
      ],
    ],
    [
      'One description, two ways to dress',
      'I can ask for a girl in a skirt and boots or build her by hand. OpenAI and Anthropic pick from the same parts and traits as the controls. The closest match is a starting point. I can change just the jacket, undo it, or keep editing when the shared AI allowance runs out.',
      [
        [
          'suggestion',
          'Bea in a red pleated skirt and boots, with the other shoe choices beside her',
          'The built-in example runs locally. A live request sends the prompt to the provider you choose. Only the resulting design can go onto the hill.',
        ],
      ],
    ],
    [
      'A visit has an ending',
      'I wanted a friend to meet the same character after I closed my tab. The shared hill stores a small recipe, so each browser can animate it independently. A private tryout stays in your tab. Turn on Persist and tap Save to share a guest for 24 hours. Changing the outfit keeps the original departure time.',
      [
        [
          'share390',
          'Nori in a track kit with the Persist tooltip open',
          'I mixed Yuzu’s head with the runner’s outfit and named this one Nori.',
        ],
        [
          'arrival390',
          'The new guest on the phone hill offering owner controls',
          'After the server confirms the spot, Nori introduces herself. This browser can edit or remove her.',
        ],
      ],
      'double phones',
    ],
    [
      'Room for three',
      'Seven residents already take up a lot of a small phone. I left three places for visitors and limited each browser to one shared guest. The server checks the last spot and saves the recipe in one transaction. Retry the same release and you get the same guest. A fixed list of names, network limits and a shared request budget keep the invitation manageable.',
      [
        [
          'friend1440',
          'Nori on the hillside in an independent desktop browser',
          'A second test browser, after the first closed. Nori is still there. The edit link is gone.',
        ],
        [
          'capacity',
          'A full hillside with guests between the regular figures',
          'A local test with all three guest spots taken. Visitors can still meet the cast until a place opens.',
        ],
      ],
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
      'I thinned out the first flowers and made the ones you plant taller. Press Software engineer a few times in the same spot. Each burst varies the number of seeds, their arcs and where they land. The swallows cross from either side so they stay out of the headline.',
      [
        [
          'sans',
          'One-line sans hillside before the residents arrived',
          'The open hill at 1440 pixels. A few tall flowers mark the ridge.',
        ],
        [
          'home',
          'The same hillside with Niko waving on the left and the cast along both slopes',
          'The same width with the cast. The runner can leave the frame. The greeting stays put.',
        ],
      ],
    ],
    [
      'A hello that waits',
      'The cats came back as little figures. On a phone I moved the greeting above my head and kept it to one thought at a time. Tap to keep reading or choose someone else. The regular navigation works either way.',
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
          'At the same width the navigation now leads to four real pages.',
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
      'What I measured',
      'I used AI critiques to spot rough edges, then ran automated checks in Chrome and WebKit. On a Mac with an M5 Pro, a 61-second hold in headless Chrome averaged 59.98 draws a second at 1440 × 900 with three test guests. The compositor flagged one partial frame. With the CPU slowed fourfold and a simulated 4 Mbit/s connection, the grass came alive after 1.9 seconds and the cast after 3.9. I still need a real phone to test sustained performance.',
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
