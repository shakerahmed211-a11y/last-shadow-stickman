export type EnemyKind = 'scout' | 'runner' | 'armored' | 'warden' | 'signal'
export type Platform = { start: number; end: number; y: number }
export type Hazard = { start: number; end: number; offset: number; type: 'rail' | 'press' }
export type Wave = { gate: number; enemies: [EnemyKind, number][]; checkpoint?: boolean; intro: string }
export type Level = {
  name: string; title: string; color: number; sky: number; width: number
  platforms: Platform[]; hazards: Hazard[]; waves: Wave[]
}
const floor = (start: number, end: number): Platform => ({ start, end, y: 447 })
const ledge = (start: number, end: number, y: number): Platform => ({ start, end, y })

export const levels: Level[] = [
  { name:'الأزقة', title:'ضوء تحت المطر', color:0x57f8dc, sky:0x10182e, width:2120,
    platforms:[floor(0,2120)], hazards:[], waves:[
      {gate:730,enemies:[['scout',965]],intro:'الحارس يرفع ذراعه قبل الضربة. جرّب الصدّ عند اقترابها.'},
      {gate:1350,enemies:[['scout',1500],['scout',1750]],intro:'اعبر الزقاق بعد إسقاط الحارسين.'},
    ] },
  { name:'محطة المترو', title:'آخر قطار', color:0xfead54, sky:0x251929, width:2510,
    platforms:[floor(0,2510),ledge(860,985,365),ledge(1160,1290,365)], hazards:[
      {start:975,end:1160,offset:0,type:'rail'},{start:1670,end:1800,offset:1.4,type:'rail'}], waves:[
      {gate:550,enemies:[['runner',740]],intro:'العدّاء يموّه بوميض أزرق. انتظر ومضته البرتقالية قبل المراوغة.'},
      {gate:1380,enemies:[['scout',1495],['runner',1895]],checkpoint:true,intro:'وميض السكة يسبق مرور التيار. اقفز فوقه.'},
      {gate:2070,enemies:[['runner',2250],['scout',2350]],intro:'الموجة الأخيرة على الرصيف.'},
    ] },
  { name:'المصنع', title:'قلب المعدن', color:0xff729e, sky:0x28172e, width:2680,
    platforms:[floor(0,2680),ledge(950,1110,351),ledge(1190,1310,284),ledge(1370,1545,350)], hazards:[
      {start:1050,end:1150,offset:0,type:'press'},{start:1450,end:1540,offset:1.6,type:'press'}], waves:[
      {gate:500,enemies:[['armored',705]],intro:'المدرّع يرفع درعه بعد هجومه. اكسره بضربة قوية من الأمام.'},
      {gate:1690,enemies:[['armored',1900],['runner',2075],['scout',2245]],checkpoint:true,intro:'تم الحفظ قبل المواجهة الأخيرة في المصنع.'},
    ] },
  { name:'أسطح المدينة', title:'فوق الهوّة', color:0xae9bff, sky:0x1b193a, width:2930,
    platforms:[floor(0,520),floor(665,1110),ledge(1265,1675,415),floor(1830,2930)], hazards:[], waves:[
      {gate:740,enemies:[['runner',970]],intro:'استخدم القفز والاندفاع لعبور الفجوات.'},
      {gate:2050,enemies:[['warden',2370]],checkpoint:true,intro:'حارس السطح يضرب مرتين. اندفع من الاجتياح أو صدّ الضربة في لحظتها.'},
    ] },
  { name:'برج الإشارة', title:'صمت المدينة', color:0x8fe6ff, sky:0x101c39, width:1710,
    platforms:[floor(0,1710)], hazards:[], waves:[
      {gate:620,enemies:[['signal',1000]],checkpoint:true,intro:'سيّد الإشارة يستعد للهجوم. اقرأ التوهّج قبل كل ضربة.'},
    ] },
]
