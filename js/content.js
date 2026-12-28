// All words, links and photo positions. One place to edit the site.
// Page coords: x 0..1 across the page, y 0..1 down it, origin top-left. w = polaroid width as a fraction of page width.
// Even pages are LEFT pages (binding on the right edge), odd pages are RIGHT pages (binding on the left edge).
// `wide` = desktop/tablet page (aspect 0.78 w/h), `tall` = phone page (aspect 0.62 w/h), shown one page at a time.
// x, y: centre as fractions of the page; w: fraction of page width; peel: which way the loose corner points (degrees), len: how much of it is loose, curl: how far it folds over (radians)
export const STICKER = { page:2, text:['show,','don’t tell.'], wide:{x:.235,y:.86,w:.37,rot:-8,peel:-34,len:.108,curl:2.55}, tall:{x:.275,y:.888,w:.43,rot:-8,peel:-34,len:.108,curl:2.55} };
// The round sticker on the first page. `a` = height / width; `shake`: it wobbles now and then.
export const TIP = { page:1, seal:true, shake:true, a:1, text:[matchMedia('(hover: none)').matches ? 'tap the' : 'click the', 'images', 'for more info'],
  wide:{x:.85,y:.45,w:.25,rot:7,peel:-48,len:.075,curl:2.2}, tall:{x:.85,y:.425,w:.28,rot:7,peel:-48,len:.075,curl:2.2} };
export const COLORS = { paper:'#F7EFDF', scrap:'#ECE0C8', blue:'#1D34D8', pink:'#E4566A', pinkInk:'#C23A50', ink:'#14227F' };
export const FONTS = { sans:'DM Sans', hand:'Nanum Pen Script', zh:'Zhi Mang Xing' };
export const TABS = [ {label:'Hello',spread:0}, {label:'About',spread:1}, {label:'By day',spread:2}, {label:'Hangzhou',spread:3}, {label:'By night',spread:4}, {label:'laidoodle',spread:5}, {label:'Content',spread:6}, {label:'Say hi',spread:7} ];
export const LINKS = { instagram:'https://www.instagram.com/doodledaron', visuals:'https://www.instagram.com/daron.visuals/', community:'https://www.instagram.com/laidoodle_', linkedin:'https://www.linkedin.com/in/daron-tang-5052b5222/', github:'https://github.com/doodledaron', drift:'https://doodledaron.github.io/penang-drift/', laidoodle:'https://laidoodle.my',
  talk:'https://www.linkedin.com/posts/daron-tang-5052b5222_%F0%9D%97%9C-%F0%9D%97%BA%F0%9D%97%AE%F0%9D%97%B1%F0%9D%97%B2-%F0%9D%97%B6%F0%9D%98%81-%F0%9D%97%B6%F0%9D%97%BB%F0%9D%98%81%F0%9D%97%BC-this-all-ugcPost-7336602829022744576-bqbh/',
  bells:'https://www.instagram.com/reel/DhW42ysNt1i/', neon:'https://www.instagram.com/reel/DhWoKMpSzm1/', tree:'https://www.instagram.com/reel/DhWpUGxSFNG/',
  there:'https://www.instagram.com/reel/Dg4xAqySSdz/', rinjani:'https://www.instagram.com/p/DdV3Qb_yP7o/', y2026:'https://www.instagram.com/p/DhIrtR_kosf/', pod1:'https://www.instagram.com/reel/DcGik0HSr7g/', pod3:'https://www.instagram.com/reel/DdT9eedyPvI/', pod4:'https://www.instagram.com/reel/DeT2Cw2yEBd/', yap:'https://www.instagram.com/reel/Db00rksSmy2/', doodle:'https://www.instagram.com/reel/Dg0PAL_yWtF/', where:'https://www.instagram.com/reel/DhUaMNPxWxz/' };
export const PAGES = [
 // The story: who I am, by day, the talk that changed things, by night, the club, the content, say hi.
 { id:'flower', art:'flower_blue', alt:'Daron’s drawing of a flower made of eyes, in blue and pink' },
 { id:'hello', title:'Daron\nTang', sub:'Creative Technologist\nbased in KL',
   hand:['by day: tech consultant for banks and financial firms.','by night: visuals enthusiast.'], foot:'tech, creativity, community.' },
 { id:'about', title:'Tech you\ncan feel', body:'I believe creativity, technology and community work best together. I use tech to turn creative ideas into experiences people can actually feel.', hand:['that’s me,','right in the middle'] },
 { id:'venn', top:'creativity', left:'tech', right:'community', alt:'Three overlapping circles: creativity, tech and community. Daron’s face, cut out of a magazine, sits where they meet' },
 { id:'day', title:'By day', body:'I’m a tech consultant for banking and financial services. I advise on and lead projects in service reliability, automation and data.', marks:['tech consultant','banking and financial services','service reliability','automation','data'],
   stats:[{n:'99.7%',t:'less time on monthly performance reports. From 2 hours to 22 seconds.'},{n:'77%',t:'fewer alert messages. From 203 to 46 a month.'}],
   note:'AI-driven incident management sends each alert to the right team and tracks it until it’s resolved. AI-generated reports go into the monthly management deck, with clear analysis and breakdowns.' },
 { id:'legal', title:'Legal files\nwith AI', more:{h:'awards and certs:',t:'click for more'}, items:[
   {h:'Legal document pipeline',m:'Freelance for a Singapore law firm, 2025',t:'Built to help lawyers prepare cases faster. AI reads, sorts and analyses their unstructured legal files.'},
   {h:'LegalKaki',m:'AWS Great Malaysia AI Hackathon 2025, Top 20 Finalist out of 1,741 participants',t:'An AI assistant that reads legal documents and answers questions about them. Built on LLMs and retrieval.',n:'(ASEAN Records title as the largest on-site academia–industry AI hackathon)'}] },
 { id:'stage', art:'daron', alt:'Daron leaning on a giant balloon he doodled on in Hangzhou, printed in blue and pink', zh:'我的双重人生\n画笔与代码的故事' },
 { id:'story', title:'The day\nit clicked', sub:'Hangzhou, 2025', body:'“My double life: a story of brush and code.” I spoke at the 2025 Magic Eyes International Children’s Comics Contest, which I’d won gold in four times and silver twice.\n\nI showed 50+ people what AI and art can do together, using Kling 2.0. That talk inspired my pivot from data science to creative technology.', link:'talk', cta:'read the post' },
 { id:'door', title:'By night', sub:'Christmas on my door', hand:['built with TouchDesigner and Claude MCP'] },
 { id:'play', items:[
   {h:'Penang\nDrift',t:'A 3D driving game set in Penang. JavaScript and Three.js.',link:'drift',cta:'Play it'},
   {h:'laidoodle\ngallery',t:'A 3D room for jam guests to walk around and doodle in. Three.js, Blender and Google Apps Script.'}] },
 { id:'jams', title:'laidoodle,\nmy doodling club' },
 { id:'numbers', stats:[{n:'6',t:'jams hosted, September to December 2026'},{n:'47',t:'doodlers, and 11 came back for more'}], link:'laidoodle', cta:'laidoodle.my', faces:['mohawk','curly','shaggy','horns','mane','crown'], alt:'Six odd faces drawn in pen by Daron, printed in blue and pink' },
 // The live numbers come from data/stats.json (see stats.js); these are the fallback, as of 27 Dec 2026: followers from the Instagram profile, views from Metricool (sum of the daily account views, 16 to 25 Dec).
 { id:'content', title:'Corporate life,\ncreative side quests', stats:[{n:'25.5K',t:'followers on Instagram'},{n:'932K',t:'views in twelve days, 16 to 27 December 2026'}], make:'What I create', motto:['show,','don’t tell.'], themes:[{h:'creativity',ids:['doodle','where']}], link:'instagram', cta:'@doodledaron' },
 { id:'posts', themes:[{h:'raw stories',ids:['y2026','yap']},{h:'podcast: a spoonful of doodle',ids:['pod1','pod3','pod4']},{h:'self improvement',ids:['there','rinjani']}] },
 { id:'eyes', art:'eyebig_blue', alt:'Daron’s drawing of a big eye',
   title:'Let’s make\nsomething', intro:'I can help with:',
   offers:[{h:'Projection and live visuals',t:'For rooms, stages and events.'},{h:'Content creation',t:'For brands: sponsored reels, UGC and collabs.'},{h:'Interactive 3D websites',t:'Games and galleries people can play with.'},{h:'AI automation workflow development',t:'Automate your business processes.'},{h:'Doodle jams and talks',t:'For teams, schools and communities.'}] },
 { id:'facts', title:'Say hi', links:[{t:'@doodledaron',n:'Instagram, main',link:'instagram'},{t:'@daron.visuals',n:'Instagram, visuals',link:'visuals'},{t:'@laidoodle_',n:'Instagram, doodle community',link:'community'},{t:'Daron Tang',n:'LinkedIn',link:'linkedin'},{t:'doodledaron',n:'GitHub',link:'github'}], sign:'stay_blue', signAlt:'Handwritten: Stay true to yourself' },
];
// The memo pad that pops up from "click for more" on the Tech page (pad.js).
export const AWARDS = { title:'Awards and certificates', groups:[
  {h:'awards', list:[['First Class Honours','Bachelor of Computer Science (Data Science)'],['Sin Chew Daily Scholar','Full Scholarship'],['AWS Great Malaysia AI Hackathon 2025','Top 20 Finalist out of 1,741 participants'],['DevMatch APUBCC 2024','3rd Place'],['iUM Disrupt 2024','3rd Runner Up'],['UMHackathon 2025, VHack USM 2022 and 2024','Participant']]},
  {h:'certificates', list:[['Dynatrace Associate Certification',''],['Grafana Trailblazer','Technical Practitioner'],['Data Engineering Professional Certificate','DeepLearning.AI and AWS'],['AI Infrastructure and Operations Fundamentals','NVIDIA'],['Google AI Essentials','']]} ] };
// The folded paper note on page 15. It starts folded; a click or Enter unfolds it.
export const FACTS = { page:15, title:'Fun facts', hint:'unfold me', list:['AWS Great Malaysia AI Hackathon 2025, Top 20 Finalist out of 1,741 participants','DevMatch APUBCC 2024, 3rd Place','iUM Disrupt 2024, 3rd Runner Up','Sin Chew Daily Scholar, Full Scholarship'],
  wide:{x:.14,y:.07,w:.74}, tall:{x:.13,y:.045,w:.76} };
// Polaroids. x,y = centre. rot in degrees, clockwise. tape: true = pink washi tape across the top edge.
export const PHOTOS = [
 { id:'talk',  page:1, cap:'hangzhou, 2025', alt:'Daron speaking on stage in Hangzhou', link:'talk', cta:'Read the post', wide:{x:.78,y:.815,w:.30,rot:6}, tall:{x:.73,y:.83,w:.38,rot:6}, tape:true },
 { id:'aws',   page:5, cap:'hackathon, 2025', alt:'Daron taking a selfie with three others in front of an AWS banner', wide:{x:.765,y:.83,w:.325,rot:-4}, tall:{x:.735,y:.838,w:.34,rot:-4}, tape:true },
 { id:'santa', page:8, cap:'santa lives here', alt:'A Santa face projected on a bedroom door', video:'santa', wide:{x:0.21,y:0.385,w:0.27,rot:-5}, tall:{x:.27,y:.314,w:.325,rot:-4}, tape:true },
 { id:'house', page:8, cap:'my bedroom door', alt:'A cartoon Christmas house projected on a bedroom door', video:'house', wide:{x:0.51,y:0.395,w:0.27,rot:3}, tall:{x:.70,y:.318,w:.325,rot:3}, tape:true },
 { id:'bells', page:8, cap:'jingle bells', alt:'Christmas bells piling up inside a door, shown by projector', video:'bells', link:'bells', cta:'Watch the reel', wide:{x:0.8,y:0.38,w:0.27,rot:-3}, tall:{x:.28,y:.578,w:.325,rot:3}, tape:true },
 { id:'tree', page:8, cap:'christmas tree', alt:'A Christmas tree drawn in red and green brush strokes on a door, shown by projector', video:'tree', link:'tree', cta:'Watch the reel', wide:{x:0.67,y:0.675,w:0.27,rot:4}, tall:{x:.70,y:.582,w:.325,rot:-3}, tape:true },
 { id:'neon', page:8, cap:'neon bells', alt:'Neon outlined bells filling a door, shown by projector', video:'neon', link:'neon', cta:'Watch the reel', wide:{x:0.35,y:0.67,w:0.27,rot:-4}, tall:{x:.69,y:.844,w:.325,rot:4}, tape:true },
 { id:'drift', page:9, cap:'drive until u siao!', alt:'The Penang Drift title screen', link:'drift', wide:{x:.72,y:.24,w:.42,rot:5}, tall:{x:.71,y:.23,w:.46,rot:5}, tape:true },
 { id:'gal',   page:9, cap:'the gallery room', alt:'The 3D laidoodle gallery room with easels', wide:{x:.33,y:.72,w:.42,rot:-4}, tall:{x:.33,y:.74,w:.46,rot:-4}, tape:true },
 { id:'pod1', page:13, cap:'ep 1: love', alt:'A Spoonful of Doodle, episode 1, about love: Daron and a guest at a warmly lit table', link:'pod1', cta:'Watch the episode', wide:{x:0.225,y:0.538,w:0.25,rot:-4}, tall:{x:0.225,y:0.527,w:0.28,rot:-4}, tape:true },
 { id:'pod3', page:13, cap:'ep 3: happiness', alt:'A Spoonful of Doodle, episode 3, about happiness: Daron and a guest laughing at a table', link:'pod3', cta:'Watch the episode', wide:{x:0.51,y:0.542,w:0.25,rot:2}, tall:{x:0.515,y:0.53,w:0.28,rot:2}, tape:false },
 { id:'pod4', page:13, cap:'ep 4: turning 27', alt:'A Spoonful of Doodle, episode 4, about life at 27: Daron and a guest in a red tiled cafe', link:'pod4', cta:'Watch the episode', wide:{x:0.795,y:0.538,w:0.25,rot:-2}, tall:{x:0.805,y:0.527,w:0.28,rot:-2}, tape:true },
 { id:'there', page:13, cap:'you will get there', alt:'Daron at a craft table, with the words: you will get there but in the meantime enjoy where you are', link:'there', cta:'Watch the reel', wide:{x:0.29,y:0.85,w:0.25,rot:-4}, tall:{x:0.3,y:0.828,w:.305,rot:-4}, tape:true },
 { id:'rinjani', page:13, cap:'rest in peaks', alt:'Daron lying flat on the rocky summit of Rinjani at sunrise, with the words: RIP, rest in peaks', link:'rinjani', cta:'See the post', wide:{x:0.7,y:0.846,w:0.25,rot:3}, tall:{x:0.7,y:0.825,w:.305,rot:3}, tape:true },
 { id:'y2026', page:13, cap:'my 2026, unfiltered', alt:'Daron talking with doodlers around a table, with the words: 2026 wasn’t perfect, but I’d read it all over again', link:'y2026', cta:'See the post', wide:{x:0.29,y:0.222,w:0.25,rot:3}, tall:{x:0.3,y:0.214,w:.305,rot:3}, tape:true },
 { id:'yap', page:13, cap:'late night yap #4', alt:'Daron talking to the camera late at night', link:'yap', cta:'Watch the reel', wide:{x:0.7,y:0.226,w:0.25,rot:-4}, tall:{x:0.7,y:0.217,w:.305,rot:-4}, tape:false },
 { id:'doodle', page:12, cap:'zero distractions', alt:'Daron bent over a sketchbook, drawing', link:'doodle', cta:'Watch the reel', wide:{x:0.29,y:0.815,w:0.27,rot:-3}, tall:{x:0.29,y:0.784,w:0.33,rot:-3}, tape:false },
 { id:'where', page:12, cap:'laidoodle content', alt:'Doodles on torn paper beside Daron, with the words: where do all our doodles go', link:'where', cta:'Watch the reel', wide:{x:0.7,y:0.819,w:0.27,rot:4}, tall:{x:0.7,y:0.787,w:0.33,rot:4}, tape:true },
 { id:'m1',    page:10, cap:'where it started', alt:'The first laidoodle jam, six people around a table', wide:{x:.29,y:.385,w:.34,rot:-6}, tall:{x:.30,y:.355,w:.40,rot:-6}, tape:true },
 { id:'m15',   page:10, cap:'october', alt:'Doodlers sitting around a long low table', wide:{x:.68,y:.40,w:.34,rot:5}, tall:{x:.70,y:.50,w:.40,rot:5}, tape:false },
 { id:'mv1',   page:10, cap:'dear future me', alt:'The group posing with their vision boards at a laidoodle jam', wide:{x:.28,y:.765,w:.35,rot:3}, tall:{x:.28,y:.735,w:.40,rot:3}, tape:true },
 { id:'host',  page:10, cap:'me, hosting', alt:'Daron hosting a laidoodle jam, talking to doodlers around a long table with drawings on the wall behind', wide:{x:.69,y:.785,w:.37,rot:-3}, tall:{x:.71,y:.83,w:.41,rot:-4}, tape:true },
];
// Daron's face, cut from a magazine and laid where the three circles meet. x,y = centre, w = width, rot clockwise.
export const CUTOUT = { page:3, wide:{x:.512,y:.548,w:.375,rot:-4}, tall:{x:.512,y:.532,w:.375,rot:-4} };
