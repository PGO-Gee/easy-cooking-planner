// Stable section labels double as keys. Store templates are copied once on creation.
const ShoppingRoute=(()=>{
  const produce='Obst & Gemüse',bread='Backwaren',meat='Fleisch & Fisch',cold='Kühlregal'
  const pantry=['Frühstück','Nudeln & Reis','Konserven & Soßen','Backen & Gewürze','Vorrat','Snacks']
  const household=['Drogerie & Haushalt','Tierbedarf']
  const templates={
    Lidl:[produce,bread,meat,cold,...pantry,...household,'Getränke','Tiefkühl'],
    REWE:[produce,bread,...pantry,meat,cold,'Tiefkühl',...household,'Getränke'],
    HIT:[bread,produce,meat,...pantry,cold,...household,'Tiefkühl','Getränke'],
    Aldi:[produce,meat,bread,cold,...pantry,'Getränke',...household,'Tiefkühl']
  }
  function template(chain){
    return [...(Object.hasOwn(templates,chain)?templates[chain]:templates.Lidl),'Sonstiges']
  }
  function section(name,category){
    if(['Obst','Gemüse'].includes(category))return produce
    if(category==='Brot & Backwaren')return bread
    if(['Vorrat','Sonstiges'].includes(category)){
      if(/nudel|penne|pasta|spaghetti|lasagne|reis\b|couscous|bulgur/i.test(name))return 'Nudeln & Reis'
      if(/haferflock|müsli|honig|marmelade|kaffee|tee\b|konfitüre/i.test(name))return 'Frühstück'
      if(/konserv|dose|soße|sauce|pesto|tomatenmark|passierte|kichererbs|kokosmilch/i.test(name))return 'Konserven & Soßen'
      if(/mehl|zucker|hefe|salz|pfeffer|gewürz|backpulver|zimt/i.test(name))return 'Backen & Gewürze'
      if(/chips|keks|schokolade|gummi[bä]|nüsse/i.test(name))return 'Snacks'
    }
    return category
  }
  // Nearby taps form one unordered batch. Ignore sections revisited much later.
  function ranks(events){
    const first=new Map(),skip=new Set()
    let last=-Infinity,batch=0
    for(const {section,time} of events){
      if(time-last>12000)batch++
      last=time
      if(first.has(section)&&first.get(section)!==batch)skip.add(section)
      else first.set(section,batch)
    }
    for(const key of skip)first.delete(key)
    return new Set(first.values()).size>1?Object.fromEntries(first):null
  }
  function order(store){
    const route=store.sections.slice()
    // Only swap neighbours with strong evidence. Locks are hard boundaries.
    for(let i=1;i<route.length;i++){
      const a=route[i-1],b=route[i]
      if(store.locked.includes(a)||store.locked.includes(b))continue
      const pairs=store.samples.filter(s=>Number.isInteger(s[a])&&Number.isInteger(s[b])&&s[a]!==s[b])
      if(pairs.length>=5&&pairs.filter(s=>s[b]<s[a]).length>=pairs.length*0.8){
        route.splice(i-1,2,b,a)
        i++
      }
    }
    return route
  }
  return {chains:Object.keys(templates),template,section,ranks,order}
})()
if(typeof module!=='undefined')module.exports=ShoppingRoute
