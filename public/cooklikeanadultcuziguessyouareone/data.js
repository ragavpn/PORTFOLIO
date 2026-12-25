// What the kitchen knows before any reels are imported. The recipes and reel sources here are samples.
// jar: [picture, width, height] when the thing lives in the cupboard; everything else is fresh.
const INGREDIENTS = {
  tomato:   { n: 'Tomatoes', c: 'veg', words: 'tomato' },
  egg:      { n: 'Eggs', c: 'dairy', words: 'egg' },
  pepper:   { n: 'Red pepper', c: 'veg', words: 'bell pepper,red pepper,capsicum' },
  onion:    { n: 'Red onion', c: 'veg', words: 'onion,shallot' },
  garlic:   { n: 'Garlic', c: 'veg', words: 'garlic' },
  spinach:  { n: 'Spinach', c: 'veg', words: 'spinach' },
  feta:     { n: 'Feta', c: 'dairy', words: 'feta' },
  parsley:  { n: 'Parsley', c: 'herb', words: 'parsley' },
  lemon:    { n: 'Lemon', c: 'fruit', words: 'lemon' },
  potato:   { n: 'Potatoes', c: 'veg', words: 'potato' },
  apple:    { n: 'Apples', c: 'fruit', words: 'apple' },
  orange:   { n: 'Oranges', c: 'fruit', words: 'orange' },
  blueberry: { n: 'Blueberries', c: 'fruit', words: 'blueberry,blueberrie' },
  butter:   { n: 'Butter', c: 'dairy', words: 'butter' },
  rice:     { n: 'Rice', c: 'grain', words: 'rice', jar: ['j_rice', 149, 214] },
  lentil:   { n: 'Red lentils', c: 'tin', words: 'lentil', jar: ['j_lentil', 149, 186] },
  chickpea: { n: 'Chickpeas', c: 'tin', words: 'chickpea,garbanzo', jar: ['j_chickpea', 158, 209] },
  pasta:    { n: 'Spaghetti', c: 'grain', words: 'spaghetti,pasta', jar: ['j_pasta', 121, 260] },
  oil:      { n: 'Olive oil', c: 'sauce', words: 'olive oil', jar: ['j_oil', 121, 260] },
  tin:      { n: 'Tinned tomatoes', c: 'tin', words: 'tinned tomato,canned tomato,passata', jar: ['j_tomato', 140, 195], img: 'tomato' },
  cumin:    { n: 'Cumin', c: 'spice', words: 'cumin', jar: ['j_cumin', 98, 135] },
  paprika:  { n: 'Paprika', c: 'spice', words: 'paprika', jar: ['j_paprika', 98, 135] },
  turmeric: { n: 'Turmeric', c: 'spice', words: 'turmeric,haldi', jar: ['j_turmeric', 98, 135] },
  honey:    { n: 'Honey', c: 'sauce', words: 'honey', jar: ['j_honey', 107, 144] },
  flour:    { n: 'Flour', c: 'grain', words: 'flour', jar: ['j_flour', 163, 223] },
  bean:     { n: 'Black beans', c: 'tin', words: 'black bean', jar: ['j_bean', 140, 172] },
};
// Aisles, in shelf order: the first five sit on the top shelf, the rest below.
const AISLES = [['veg', 'Vegetables'], ['fruit', 'Fruit'], ['herb', 'Herbs'], ['dairy', 'Dairy and eggs'], ['meat', 'Meat and fish'],
  ['spice', 'Spices'], ['grain', 'Rice, pasta, flour'], ['tin', 'Beans and tins'], ['sauce', 'Oils and sauces'], ['other', 'Everything else']];
// First guess at the aisle for something new. The cook can always move it.
const AISLE_WORDS = {
  sauce: 'sauce,oil,vinegar,ketchup,mayo,mustard,syrup,paste,tahini,miso,jam,peanut butter,harissa,dressing,pesto,stock',
  spice: 'spice,powder,salt,peppercorn,black pepper,cinnamon,cardamom,clove,nutmeg,masala,sumac,zaatar,oregano,chilli flake,saffron,seed,turmeric',
  tin: 'bean,lentil,tin,can of,canned,pea,dal,hummus',
  grain: 'rice,pasta,noodle,flour,bread,oat,couscous,bulgur,quinoa,tortilla,pitta,flatbread,cereal,sugar,macaroni',
  meat: 'chicken,beef,lamb,mince,turkey,pork,sausage,bacon,fish,salmon,tuna,prawn,shrimp,steak',
  dairy: 'milk,cheese,yogurt,yoghurt,cream,butter,paneer,mozzarella,parmesan,labneh,egg,tofu',
  herb: 'coriander,cilantro,mint,basil,dill,thyme,rosemary,chive,sage,parsley',
  fruit: 'banana,apple,orange,mango,berry,berries,grape,melon,pineapple,peach,pear,plum,lime,lemon,date,fig,kiwi,avocado,pomegranate,cherry,cherries',
  veg: 'carrot,cucumber,lettuce,cabbage,broccoli,cauliflower,aubergine,eggplant,courgette,zucchini,mushroom,potato,tomato,onion,chilli,ginger,leek,celery,corn,okra,beet,radish,kale,salad,pepper,pumpkin,squash',
};
// Pretend dates for the sample pantry, counted from the first visit, until real ones are added.
const SAMPLE_DAYS = { spinach: 2, blueberry: 3, tomato: 4, parsley: 4, feta: 9, egg: 12 };
const START_WITHOUT = ['lemon', 'honey'];         // out of stock on the very first visit
const STAND_IN = { tomato: ['tin'], tin: ['tomato'] };

const RECIPES = [
  { id: 'shakshuka', title: ['Shak', 'shuka'], name: 'Shakshuka', cui: 'North African', time: 25, serves: 2, photo: 'img/pan.webp',
    ing: [['tomato', '400 g'], ['pepper', '1'], ['onion', '1'], ['garlic', '3 cloves'], ['cumin', '1 tsp'], ['paprika', '2 tsp'], ['egg', '4'], ['feta', '100 g'], ['parsley', 'a handful'], ['oil', '2 tbsp']],
    steps: [
      { h: 'Soften the onion', t: 'Warm the oil in a wide pan on a medium heat. Add the sliced onion and pepper with a pinch of salt. Stir now and then until floppy and sweet.', min: 8, use: ['oil', 'onion', 'pepper'] },
      { h: 'Wake up the spices', t: 'Add the sliced garlic, cumin and paprika. Keep it moving. Stop as soon as it smells good, because spices burn fast.', min: 1, use: ['garlic', 'cumin', 'paprika'] },
      { h: 'Crush the tomatoes', t: 'Tip in the tomatoes and crush them with the spoon. Simmer until a line drawn through the sauce stays open.', min: 8, use: ['tomato'] },
      { h: 'Crack in the eggs', t: 'Press four hollows into the sauce with the back of a spoon. One egg in each. Lid on, low heat, until the whites set and the yolks still wobble.', min: 6, use: ['egg'] },
      { h: 'Finish it off', t: 'Take it off the heat. Crumble over the feta, tear over the parsley, and bring the pan to the table with bread.', use: ['feta', 'parsley'] }],
    alts: [{ step: 3, h: 'Feta goes in early', t: 'Crumble half the feta in before the eggs. It melts into the sauce.', src: 1 }, { step: 2, h: 'Make it green', t: 'Stir in two big handfuls of spinach once the tomatoes have cooked down.', src: 2 }],
    src: [['Reel A', '41K'], ['Reel B', '18K'], ['Reel C', '9K']] },
  { id: 'tomato-eggs', title: ['Tomato', 'eggs'], name: 'Tomato eggs', cui: 'Chinese', time: 25, serves: 2,
    ing: [['egg', '4'], ['tomato', '300 g'], ['garlic', '2 cloves'], ['rice', '150 g'], ['oil', '2 tbsp']],
    steps: [
      { h: 'Start the rice', t: 'Rinse the rice until the water runs clear. Add 225 ml water, bring to the boil, then cover on the lowest heat.', min: 12, use: ['rice'] },
      { h: 'Scramble, barely', t: 'Beat the eggs with a pinch of salt. Hot pan, half the oil, eggs in. Fold big soft curds and lift them out while they still look wet.', min: 1, use: ['egg', 'oil'] },
      { h: 'Melt the tomatoes', t: 'Rest of the oil, then the garlic, then the tomatoes in wedges with a pinch of sugar and salt. Cook until they slump into a sauce.', min: 5, use: ['garlic', 'tomato'] },
      { h: 'Bring them together', t: 'Fold the eggs back through the sauce until just cooked. Spoon it all over the rice.', min: 1, use: ['egg', 'rice'] }],
    alts: [{ step: 2, h: 'More sauce', t: 'Add a splash of water with the tomatoes so there is plenty for the rice.', src: 1 }], src: [['Reel D', '27K'], ['Reel E', '6K']] },
  { id: 'red-dal', title: ['Red', 'dal'], name: 'Red dal', cui: 'Indian', time: 30, serves: 3,
    ing: [['lentil', '200 g'], ['tin', '200 g'], ['onion', '1'], ['garlic', '4 cloves'], ['cumin', '2 tsp'], ['paprika', '1 tsp'], ['oil', '3 tbsp'], ['rice', '200 g']],
    steps: [
      { h: 'Simmer the lentils', t: 'Rinse the lentils. Cover with 800 ml water, bring to the boil, skim off the foam, then simmer until they fall apart.', min: 18, use: ['lentil'] },
      { h: 'Brown the onion', t: 'In a second pan, cook the onion in the oil until properly brown at the edges.', min: 10, use: ['onion', 'oil'] },
      { h: 'Sizzle the spices', t: 'Garlic, cumin and paprika into the onion pan. When the cumin crackles, it is done.', min: 1, use: ['garlic', 'cumin', 'paprika'] },
      { h: 'Pour it all in', t: 'Stir the tomatoes into the lentils, then tip over the sizzling pan. Salt it well, and eat it with the rice.', min: 5, use: ['tin', 'rice'] }],
    alts: [{ step: 3, h: 'Sharper', t: 'Finish with a squeeze of lemon and a handful of spinach.', src: 1 }], src: [['Reel F', '33K'], ['Reel G', '12K']] },
  { id: 'pomodoro', title: ['Pomo', 'doro'], name: 'Spaghetti pomodoro', cui: 'Italian', time: 20, serves: 2,
    ing: [['pasta', '200 g'], ['tin', '400 g'], ['garlic', '3 cloves'], ['oil', '4 tbsp'], ['parsley', 'a little']],
    steps: [
      { h: 'Warm the garlic', t: 'Slice the garlic thin. Put it in cold oil, then bring up the heat slowly until the edges just turn gold.', min: 3, use: ['garlic', 'oil'] },
      { h: 'Reduce the sauce', t: 'Add the tomatoes and a good pinch of salt. Let it bubble until thick and glossy.', min: 12, use: ['tin'] },
      { h: 'Boil the pasta', t: 'Salted water, rolling boil. Pull the pasta a minute before the packet says and keep a mug of the water.', min: 8, use: ['pasta'] },
      { h: 'Toss hard', t: 'Pasta into the sauce with a splash of its water. Toss on a high heat until it clings. Parsley over the top.', min: 1, use: ['pasta', 'parsley'] }],
    alts: [], src: [['Reel H', '52K']] },
  { id: 'lemon-chickpeas', title: ['Lemon', 'chickpeas'], name: 'Lemon chickpeas', cui: 'Greek', time: 20, serves: 2,
    ing: [['chickpea', '400 g cooked'], ['spinach', '200 g'], ['lemon', '1'], ['garlic', '4 cloves'], ['onion', '1'], ['oil', '4 tbsp'], ['feta', '80 g']],
    steps: [
      { h: 'Crisp the chickpeas', t: 'Pat the chickpeas dry. Fry them in hot oil without fussing, until they blister and pop.', min: 8, use: ['chickpea', 'oil'] },
      { h: 'Add the onion', t: 'Turn the heat down. Onion and garlic in, and cook until soft.', min: 6, use: ['onion', 'garlic'] },
      { h: 'Wilt the spinach', t: 'Pile in the spinach. It looks like too much. It is not.', min: 2, use: ['spinach'] },
      { h: 'Squeeze the lemon', t: 'Zest and juice of the lemon, off the heat. Feta over the top.', use: ['lemon', 'feta'] }],
    alts: [{ step: 0, h: 'Add heat', t: 'A teaspoon of paprika goes in with the chickpeas.', src: 1 }], src: [['Reel I', '15K'], ['Reel J', '8K']] },
  { id: 'spinach-frittata', title: ['Frit', 'tata'], name: 'Spinach frittata', cui: 'Italian', time: 25, serves: 3,
    ing: [['egg', '6'], ['spinach', '150 g'], ['feta', '100 g'], ['pepper', '1'], ['onion', '1'], ['oil', '2 tbsp']],
    steps: [
      { h: 'Soften the veg', t: 'Onion and pepper in the oil, in a pan that can go under the grill. Cook until soft.', min: 8, use: ['onion', 'pepper', 'oil'] },
      { h: 'Wilt the spinach', t: 'Add the spinach and cook until the pan is dry again. Wet spinach makes a wet frittata.', min: 3, use: ['spinach'] },
      { h: 'Pour in the eggs', t: 'Beat the eggs with salt, pour them in, drop the feta over. Low heat until the edges set.', min: 7, use: ['egg', 'feta'] },
      { h: 'Finish under the grill', t: 'Grill until puffed, golden and set in the middle. Rest it for a minute before you cut it.', min: 3 }],
    alts: [], src: [['Reel K', '22K']] },
  { id: 'black-bean-bowl', title: ['Bean', 'bowl'], name: 'Black bean bowl', cui: 'Mexican', time: 25, serves: 2,
    ing: [['bean', '400 g cooked'], ['rice', '150 g'], ['pepper', '1'], ['onion', '1'], ['tomato', '2'], ['cumin', '1 tsp'], ['paprika', '1 tsp'], ['garlic', '2 cloves'], ['oil', '2 tbsp']],
    steps: [
      { h: 'Start the rice', t: 'Rinse, cover with 225 ml water, boil, then lid on and lowest heat.', min: 12, use: ['rice'] },
      { h: 'Char the peppers', t: 'Very hot pan. Pepper strips and half the onion. Leave them alone until they blacken at the edges.', min: 6, use: ['pepper', 'onion', 'oil'] },
      { h: 'Spice the beans', t: 'Garlic, cumin and paprika in a small pan with oil, then the beans and a splash of water. Mash a few to thicken.', min: 6, use: ['garlic', 'cumin', 'paprika', 'bean'] },
      { h: 'Build the bowl', t: 'Chop the tomato with the last of the onion and some salt. Rice, beans, peppers, then that on top.', use: ['tomato'] }],
    alts: [{ step: 3, h: 'Egg on top', t: 'A fried egg with a runny yolk does the job of a sauce.', src: 1 }], src: [['Reel L', '30K'], ['Reel M', '11K']] },
  { id: 'honey-feta-flatbread', title: ['Honey', 'feta'], name: 'Honey feta flatbread', cui: 'Turkish', time: 35, serves: 2,
    ing: [['flour', '200 g'], ['oil', '3 tbsp'], ['feta', '120 g'], ['onion', '1'], ['honey', '1 tbsp'], ['parsley', 'a little']],
    steps: [
      { h: 'Make a dough', t: 'Flour, half a teaspoon of salt, a tablespoon of oil and about 110 ml warm water. Knead until smooth, then cover it.', min: 15, use: ['flour', 'oil'] },
      { h: 'Roast the onion', t: 'Onion wedges in oil, in a hot oven at 220C, until dark at the tips.', min: 15, use: ['onion', 'oil'] },
      { h: 'Char the bread', t: 'Roll it thin. Dry pan, as hot as it goes, a couple of minutes a side.', min: 4 },
      { h: 'Pile it up', t: 'Feta, onions, then honey while the bread is still hot. Parsley last.', use: ['feta', 'honey', 'parsley'] }],
    alts: [], src: [['Reel N', '19K']] },
  { id: 'falafel', title: ['Fala', 'fel'], name: 'Falafel', cui: 'Middle Eastern', time: 40, serves: 4, note: 'Soak the chickpeas overnight first',
    ing: [['chickpea', '250 g dried, soaked'], ['onion', '1'], ['garlic', '4 cloves'], ['parsley', 'a big bunch'], ['cumin', '2 tsp'], ['flour', '1 tbsp'], ['lemon', '1'], ['oil', 'for frying']],
    steps: [
      { h: 'Blitz it rough', t: 'Drained soaked chickpeas, never tinned. Blitz with the onion, garlic, parsley, cumin and salt until it looks like wet sand.', use: ['chickpea', 'onion', 'garlic', 'parsley', 'cumin'] },
      { h: 'Rest it', t: 'Stir in the flour. Chill until it holds its shape when you squeeze it.', min: 20, use: ['flour'] },
      { h: 'Fry them', t: 'Shape small patties. Fry in 3 cm of oil at 175C, a few at a time, until deep brown and cooked through.', min: 5, use: ['oil'] },
      { h: 'Drain and squeeze', t: 'Onto paper, salt straight away, lemon over the top.', use: ['lemon'] }],
    alts: [{ step: 2, h: 'Baked', t: 'Brush with oil and bake at 200C for 25 minutes. Turn them halfway.', src: 1 }], src: [['Reel O', '38K'], ['Reel P', '7K']] },
];

// Things worth making from what is already on the shelf.
const DIY = [
  { n: 'Harissa', need: ['paprika', 'cumin', 'garlic', 'oil'], min: 4, how: ['Toast 1 tsp cumin in a dry pan for 30 seconds.', 'Mix with 3 tbsp paprika, 2 grated garlic cloves and a good pinch of salt.', 'Stir in 5 tbsp olive oil until it is a loose paste.', 'Keep it in the fridge and use it within 3 days.'] },
  { n: 'Fresh pasta', need: ['flour', 'egg'], min: 45, how: ['Tip 200 g flour into a heap and crack 2 eggs into the middle.', 'Work it into a dough and knead for 8 minutes.', 'Wrap it and rest it for 30 minutes.', 'Roll it thin, cut it, and boil it for 2 minutes.'] },
  { n: 'Garlic sauce', need: ['garlic', 'oil', 'lemon'], min: 10, how: ['Blend 8 garlic cloves with half a teaspoon of salt.', 'With the blender running, add 200 ml oil in a very thin stream.', 'Loosen it with lemon juice as it thickens.', 'Keep it in the fridge and use it within 3 days.'] },
  { n: 'Flatbread', need: ['flour', 'oil'], min: 25, how: ['Mix 200 g flour, half a teaspoon of salt, 1 tbsp oil and 110 ml warm water.', 'Knead until smooth and rest for 15 minutes.', 'Roll four thin rounds.', 'Cook in a dry, very hot pan for 2 minutes a side.'] },
  { n: 'Tomato sauce', need: ['tin', 'garlic', 'oil'], min: 15, how: ['Warm 2 sliced garlic cloves in 3 tbsp oil until just gold.', 'Add a tin of tomatoes and a pinch of salt.', 'Simmer for 12 minutes and crush it smooth.'] },
  { n: 'Honey dressing', need: ['honey', 'lemon', 'oil'], min: 2, how: ['Put 1 tbsp honey, the juice of a lemon and 5 tbsp oil in a jar.', 'Add a pinch of salt.', 'Shake it hard until it turns cloudy.'] },
];
