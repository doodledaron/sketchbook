// All words, links and photo positions. One place to edit the site.
// Page coords: x 0..1 across the page, y 0..1 down it, origin top-left. w = polaroid width as a fraction of page width.
// Even pages are LEFT pages (binding on the right edge), odd pages are RIGHT pages (binding on the left edge).
// `wide` = desktop/tablet page (aspect 0.78 w/h), `tall` = phone page (aspect 0.62 w/h), shown one page at a time.
export const COLORS = { paper:'#F7EFDF', scrap:'#ECE0C8', blue:'#1D34D8', pink:'#E4566A', pinkInk:'#C23A50', ink:'#14227F' };
export const FONTS = { sans:'DM Sans', hand:'Nanum Pen Script', zh:'Zhi Mang Xing' };
export const TABS = [ {label:'Hello',spread:0}, {label:'About',spread:1}, {label:'Tech',spread:2}, {label:'Creative',spread:3}, {label:'Hangzhou',spread:4}, {label:'Content',spread:5}, {label:'Community',spread:6}, {label:'Fun facts',spread:7} ];
export const LINKS = { instagram:'https://www.instagram.com/doodledaron', visuals:'https://www.instagram.com/daron.visuals/', community:'https://www.instagram.com/laidoodle_', linkedin:'https://www.linkedin.com/in/daron-tang-5052b5222/', github:'https://github.com/doodledaron', drift:'https://doodledaron.github.io/penang-drift/', laidoodle:'https://laidoodle.my',
  talk:'https://www.linkedin.com/posts/daron-tang-5052b5222_%F0%9D%97%9C-%F0%9D%97%BA%F0%9D%97%AE%F0%9D%97%B1%F0%9D%97%B2-%F0%9D%97%B6%F0%9D%98%81-%F0%9D%97%B6%F0%9D%97%BB%F0%9D%98%81%F0%9D%97%BC-this-all-ugcPost-7336602829022744576-bqbh/',
  bells:'https://www.instagram.com/reel/DhW42ysNt1i/', neon:'https://www.instagram.com/reel/DhWoKMpSzm1/', tree:'https://www.instagram.com/reel/DhWpUGxSFNG/' };
export const PAGES = [
 { id:'flower', art:'flower_blue', alt:'Daron’s drawing of a flower made of eyes, in blue and pink' },
 { id:'hello', title:'Daron\nTang', sub:'Creative Technologist\nbased in KL',
   hand:['by day: tech consultant for banks and financial firms.','by night: visuals enthusiast.'], foot:'tech, creativity, community.' },
 { id:'about', title:'Tech you\ncan feel', body:'I believe creativity, technology and community work best together. I use tech to turn creative ideas into experiences people can actually feel.', hand:['that’s me,','right in the middle'] },
 { id:'venn', top:'creativity', left:'tech', right:'community', alt:'Three overlapping circles: creativity, tech and community. Daron’s face, cut out of a magazine, sits where they meet' },
 { id:'day', title:'By day', body:'I’m a tech consultant for banking and financial services. I advise on and lead projects in service reliability, automation and data.',
   stats:[{n:'99.7%',t:'less time on monthly performance reports. From 2 hours to 22 seconds.'},{n:'77%',t:'fewer alert messages. From 203 to 46 a month.'}],
   note:'AI-driven incident management sends each alert to the right team and tracks it until it’s resolved. AI-generated reports go into the monthly management deck, with clear analysis and breakdowns.' },
 { id:'legal', title:'Legal files\nwith AI', items:[
   {h:'Legal document pipeline',m:'Freelance for a Singapore law firm, 2025',t:'Built to help lawyers prepare cases faster. AI reads, sorts and analyses their unstructured legal files.'},
   {h:'LegalKaki',m:'Great Malaysia AI Hackathon 2025, Top 20 Finalist',t:'An AI assistant that reads legal documents and answers questions about them. Built on LLMs and retrieval.'}] },
 { id:'door', title:'Christmas\non my door', hand:['made in TouchDesigner, shown by projector. Christmas 2026'], },
 { id:'play', items:[
   {h:'Penang\nDrift',t:'A 3D driving game set in Penang. JavaScript and Three.js.',link:'drift',cta:'Play it'},
   {h:'laidoodle\ngallery',t:'A 3D room for jam guests to walk around and doodle in. Three.js, Blender and Google Apps Script.'}] },
 { id:'stage', art:'daron', alt:'Daron leaning on a giant balloon he doodled on in Hangzhou, printed in blue and pink', zh:'我的双重人生\n画笔与代码的故事' },
 { id:'story', title:'The day\nit clicked', sub:'Hangzhou, 2025', body:'“My double life: a story of brush and code.” I spoke at the 2025 Magic Eyes International Children’s Comics Contest, which I’d won gold in four times and silver twice.\n\nI showed 50+ people what AI and art can do together, using Kling 2.0. That talk inspired my pivot from data science to creative technology.', link:'talk', cta:'read the post' },
 // The live numbers come from data/stats.json (see stats.js); these are the fallback, as of 27 Dec 2026: followers from the Instagram profile, views from Metricool (sum of the daily account views, 16 to 25 Dec).
 { id:'content', title:'Corporate life,\ncreative side quests', stats:[{n:'24.9K',t:'followers on Instagram'},{n:'838K',t:'views in ten days, 16 to 25 December 2026'}], link:'instagram', cta:'@doodledaron' },
 { id:'posts', hand:'pick one up, watch the reel' },
 { id:'jams', title:'laidoodle,\nmy doodling club' },
 { id:'numbers', stats:[{n:'6',t:'jams hosted, September to December 2026'},{n:'50',t:'attendances across the first five'}], link:'laidoodle', cta:'laidoodle.my', faces:['mohawk','curly','shaggy','horns','mane','crown'], alt:'Six odd faces drawn in pen by Daron, printed in blue and pink' },
 { id:'eyes', art:'eyebig_blue', hand:['i love doodles,','every time.'], alt:'Daron’s drawing of a big eye',
   title:'Let’s make\nsomething', intro:'I can help with:',
   offers:[{h:'Projection and live visuals',t:'For rooms, stages and events.'},{h:'Interactive 3D websites',t:'Games and galleries people can play with.'},{h:'AI tools and automation',t:'Document readers, alerts and reports.'},{h:'Doodle jams and talks',t:'For teams, schools and communities.'}], link:'instagram', cta:'dm me' },
 { id:'facts', title:'Say hi', links:[{t:'@doodledaron',n:'Instagram, main',link:'instagram'},{t:'@daron.visuals',n:'Instagram, visuals',link:'visuals'},{t:'@laidoodle_',n:'Instagram, doodle community',link:'community'},{t:'Daron Tang',n:'LinkedIn',link:'linkedin'},{t:'doodledaron',n:'GitHub',link:'github'}], sign:'stay_blue', signAlt:'Handwritten: Stay true to yourself' },
];
// The folded paper note on page 15. It starts folded; a click or Enter unfolds it.
export const FACTS = { page:15, title:'Fun facts', hint:'unfold me', list:['Great Malaysia AI Hackathon 2025, Top 20 Finalist','DevMatch APUBCC 2024, 3rd Place','iUM Disrupt 2024, 3rd Runner Up','Sin Chew Daily Scholar, Full Scholarship'],
  wide:{x:.14,y:.07,w:.74}, tall:{x:.13,y:.045,w:.76} };
// Polaroids. x,y = centre. rot in degrees, clockwise. tape: true = pink washi tape across the top edge.
export const PHOTOS = [
 { id:'talk',  page:1, cap:'hangzhou, 2025', alt:'Daron speaking on stage in Hangzhou', link:'talk', cta:'Read the post', wide:{x:.78,y:.815,w:.30,rot:6}, tall:{x:.73,y:.83,w:.38,rot:6}, tape:true },
 { id:'aws',   page:5, cap:'hackathon, 2025', alt:'Daron taking a selfie with three others in front of an AWS banner', wide:{x:.72,y:.79,w:.38,rot:-5}, tall:{x:.70,y:.84,w:.36,rot:-5}, tape:true },
 { id:'santa', page:6, cap:'santa lives here', alt:'A Santa face projected on a bedroom door', video:'santa', wide:{x:.30,y:.475,w:.42,rot:-5}, tall:{x:.32,y:.395,w:.50,rot:-5}, tape:true },
 { id:'house', page:6, cap:'my bedroom door', alt:'A cartoon Christmas house projected on a bedroom door', video:'house', wide:{x:.67,y:.63,w:.42,rot:4}, tall:{x:.66,y:.625,w:.50,rot:4}, tape:true },
 { id:'drift', page:7, cap:'drive until u siao!', alt:'The Penang Drift title screen', link:'drift', wide:{x:.72,y:.24,w:.42,rot:5}, tall:{x:.71,y:.23,w:.46,rot:5}, tape:true },
 { id:'gal',   page:7, cap:'the gallery room', alt:'The 3D laidoodle gallery room with easels', wide:{x:.33,y:.72,w:.42,rot:-4}, tall:{x:.33,y:.74,w:.46,rot:-4}, tape:true },
 { id:'bells', page:11, cap:'jingle bells', alt:'Christmas bells piling up inside a door, shown by projector', video:'bells', link:'bells', cta:'Watch the reel', wide:{x:.36,y:.30,w:.46,rot:-5}, tall:{x:.37,y:.255,w:.54,rot:-5}, tape:true },
 { id:'tree', page:11, cap:'christmas tree', alt:'A Christmas tree drawn in red and green brush strokes on a door, shown by projector', video:'tree', link:'tree', cta:'Watch the reel', wide:{x:.71,y:.615,w:.39,rot:4}, tall:{x:.69,y:.575,w:.46,rot:4}, tape:true },
 { id:'neon', page:11, cap:'neon bells', alt:'Neon outlined bells filling a door, shown by projector', video:'neon', link:'neon', cta:'Watch the reel', wide:{x:.30,y:.765,w:.37,rot:-3}, tall:{x:.31,y:.80,w:.45,rot:-4}, tape:false },
 { id:'m1',    page:12, cap:'where it started', alt:'The first laidoodle jam, six people around a table', wide:{x:.29,y:.385,w:.34,rot:-6}, tall:{x:.30,y:.355,w:.40,rot:-6}, tape:true },
 { id:'m15',   page:12, cap:'october', alt:'Doodlers sitting around a long low table', wide:{x:.68,y:.40,w:.34,rot:5}, tall:{x:.70,y:.50,w:.40,rot:5}, tape:false },
 { id:'mv1',   page:12, cap:'dear future me', alt:'The group posing with their vision boards at a laidoodle jam', wide:{x:.46,y:.78,w:.40,rot:-2}, tall:{x:.35,y:.80,w:.44,rot:-3}, tape:true },
];
// Daron's face, cut from a magazine and laid where the three circles meet. x,y = centre, w = width, rot clockwise.
export const CUTOUT = { page:3, wide:{x:.512,y:.548,w:.375,rot:-4}, tall:{x:.512,y:.532,w:.375,rot:-4} };
