// English names and schedule values adapted from the supplied A2Tools Event Timers v0.9.9 data.
const EVENTS = [
  {
    "id": "invasion-elyos",
    "kind": "event",
    "name": "Dimensional Invasion",
    "side": "elyos",
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      30,
      90,
      150,
      210,
      270,
      330,
      390,
      450,
      510,
      570,
      630,
      690,
      750,
      810,
      870,
      930,
      990,
      1050,
      1110,
      1170,
      1230,
      1290,
      1350,
      1410
    ],
    "minutes": 13,
    "enter": 180
  },
  {
    "id": "festival-elyos",
    "kind": "event",
    "name": "Shugo Festival",
    "side": "elyos",
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      0,
      60,
      120,
      180,
      240,
      300,
      360,
      420,
      480,
      540,
      600,
      660,
      720,
      780,
      840,
      900,
      960,
      1020,
      1080,
      1140,
      1200,
      1260,
      1320,
      1380
    ],
    "minutes": 7,
    "enter": 180
  },
  {
    "id": "invasion-asmodian",
    "kind": "event",
    "name": "Dimensional Invasion",
    "side": "asmodian",
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      30,
      90,
      150,
      210,
      270,
      330,
      390,
      450,
      510,
      570,
      630,
      690,
      750,
      810,
      870,
      930,
      990,
      1050,
      1110,
      1170,
      1230,
      1290,
      1350,
      1410
    ],
    "minutes": 13,
    "enter": 180
  },
  {
    "id": "festival-asmodian",
    "kind": "event",
    "name": "Shugo Festival",
    "side": "asmodian",
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      0,
      60,
      120,
      180,
      240,
      300,
      360,
      420,
      480,
      540,
      600,
      660,
      720,
      780,
      840,
      900,
      960,
      1020,
      1080,
      1140,
      1200,
      1260,
      1320,
      1380
    ],
    "minutes": 7,
    "enter": 180
  },
  {
    "id": "artifact",
    "kind": "event",
    "name": "Artifact Siege",
    "area": "Lower Abyss",
    "side": null,
    "days": [
      4,
      6
    ],
    "starts": [
      1260
    ],
    "regionalStartOffsetMinutes": {"Asia/Seoul": 5},
    "serverStartOffsetMinutes": {"1506": 10},
    "preparationMinutes": 10,
    "scheduledWindowMinutes": 30,
    "minutes": 15
  },
  {
    "id": "boss-kaira",
    "kind": "boss",
    "name": "Watcher Kaira",
    "side": null,
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      60,
      240,
      420,
      600,
      780,
      960,
      1140,
      1320
    ],
    "minutes": 15
  },
  {
    "id": "boss-nahma",
    "kind": "boss",
    "name": "Guardian Lord Nahma",
    "side": null,
    "days": [
      0,
      5
    ],
    "starts": [
      1265
    ],
    "serverStartOffsetMinutes": {"1506": 5},
    "minutes": 15
  },
  {"id":"boss-executor-tamasa","kind":"boss","name":"Executor Tamasa","side":null,"days":[4,6],"starts":[1290],"regionalStartOffsetMinutes":{"Asia/Seoul":5},"serverStartOffsetMinutes":{"1506":10},"minutes":15},
  {"id":"boss-executor-argo","kind":"boss","name":"Executor Argo","side":null,"days":[4,6],"starts":[1290],"regionalStartOffsetMinutes":{"Asia/Seoul":5},"serverStartOffsetMinutes":{"1506":10},"minutes":15},
  {"id":"boss-executor-kaira","kind":"boss","name":"Executor Kaira","side":null,"days":[4,6],"starts":[1290],"regionalStartOffsetMinutes":{"Asia/Seoul":5},"serverStartOffsetMinutes":{"1506":10},"minutes":15},
  // Global Dec 30: published regional wall-clock starts only; no inferred duration,
  // preparation phase or inherited Lower Abyss server-group offset.
  {"id":"abyss-outland","kind":"event","name":"Abyss Outland","area":"Outland","side":null,"days":[0,1,2,3,4,5,6],"starts":[670,700,730,760,790,820,1210,1240,1270,1300,1330,1360,1390,1420],"minutes":0,"startOnly":true},
  {"id":"artifact-middle","kind":"event","name":"Middle Abyss Artifact Siege","area":"Middle Abyss","side":null,"days":[4,6],"starts":[1260],"minutes":0,"startOnly":true},
  {"id":"boss-middle-nahma","kind":"boss","name":"Enraged Guardian Lord Nahma","area":"Middle Abyss","side":null,"days":[0,5],"starts":[1260],"minutes":0,"startOnly":true},
  {"id":"boss-middle-ducal","kind":"boss","name":"Turncoat Ducal","area":"Middle Abyss","side":null,"days":[4,6],"starts":[1290],"minutes":0,"startOnly":true},
  {"id":"boss-middle-dramos","kind":"boss","name":"Executioner Dramos","area":"Middle Abyss","side":null,"days":[4,6],"starts":[1290],"minutes":0,"startOnly":true},
  {"id":"boss-middle-marakha","kind":"boss","name":"Ravager Marakha","area":"Middle Abyss","side":null,"days":[4,6],"starts":[1290],"minutes":0,"startOnly":true},
  {
    "id": "rift",
    "kind": "event",
    "name": "Spacetime Rift",
    "side": null,
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      120,
      300,
      480,
      660,
      840,
      1020,
      1200,
      1380
    ],
    "minutes": 10
  },
  {
    "id": "daily",
    "kind": "reset",
    "name": "Daily reset",
    "side": null,
    "days": [
      0,
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "starts": [
      420
    ],
    "minutes": 0,
    "utc": true
  },
  {
    "id": "weekly",
    "kind": "reset",
    "name": "Weekly reset",
    "side": null,
    "days": [
      3
    ],
    "starts": [
      420
    ],
    "minutes": 0,
    "utc": true
  }
];
// Nominal Global respawn intervals are preset metadata only; live reports drive countdowns.
const BOSSES = [
  {
    "id": "field:101001",
    "name": "Neikel of the East",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101002",
    "name": "Rotten Kutar",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101003",
    "name": "Kernon of the West",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101004",
    "name": "Kusan the Mad Gladiator",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101005",
    "name": "Ritualist Garshim",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101006",
    "name": "Bodyguard Teegant",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101007",
    "name": "Blooming Korin",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101008",
    "respawnHours": 3,
    "name": "Furious Saursus",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101009",
    "respawnHours": 3,
    "name": "Bloodfang Pnyn",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101010",
    "respawnHours": 3,
    "name": "Heretic Layla",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101011",
    "name": "Black Tentacle Lawa",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101012",
    "respawnHours": 6,
    "name": "Phantasm Kasia",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101013",
    "name": "Centurion Demiros",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101014",
    "respawnHours": 6,
    "name": "Divine Ansas",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101015",
    "respawnHours": 3,
    "name": "Harvest Manager Moshav",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101016",
    "name": "Sentinel K'nash",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101017",
    "name": "Scholar Aulla",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101018",
    "name": "Forest Warrior Aullamu",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101019",
    "name": "Chaser Taulo",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101020",
    "respawnHours": 6,
    "name": "Researcher Setram",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101021",
    "name": "Eternal Gartua",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101022",
    "respawnHours": 6,
    "name": "Silent Dartan",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101023",
    "respawnHours": 6,
    "name": "Soul Ruler Kashapa",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:101024",
    "name": "High Commander Lagta",
    "area": "Verteron",
    "side": "elyos"
  },
  {
    "id": "field:111001",
    "name": "Melted Danar",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111002",
    "name": "Black Warrior Aed",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111003",
    "name": "Faithful Rajit",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111004",
    "name": "Berserker Vargor",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111005",
    "name": "Predator Garsan",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111006",
    "name": "Blood Warrior Lannar",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111007",
    "name": "Deceiver Trid",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111008",
    "name": "Blue Wave Kelpina",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111009",
    "name": "High Overseer Nutah",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111010",
    "respawnHours": 3,
    "name": "Advisor Resana",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111011",
    "respawnHours": 3,
    "name": "Special Operations Leader Linx",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111012",
    "name": "Desecrator Newbold",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111013",
    "name": "Specter Archon Axios",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111014",
    "respawnHours": 3,
    "name": "Addicted Hardirun",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111015",
    "name": "Executioner Barthien",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111016",
    "respawnHours": 6,
    "name": "Drakan Battalion Weapon Guruta",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111017",
    "respawnHours": 3,
    "name": "Veteran Shujakan",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111018",
    "name": "Visionary Karuka",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111019",
    "respawnHours": 6,
    "name": "Dark Shadow Vishwada",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111020",
    "respawnHours": 6,
    "name": "Sharp Shylak",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111021",
    "name": "Immortal Gartua",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111022",
    "name": "High Commander Lagta",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111023",
    "respawnHours": 6,
    "name": "Soul Ruler Kashapa",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:111024",
    "respawnHours": 6,
    "name": "Silent Dartan",
    "area": "Altgard",
    "side": "asmodian"
  },
  {
    "id": "field:2001",
    "name": "Argo, the Spirit King",
    "area": "Abyss",
    "side": null,
    "kind":"boss","days":[0,1,2,3,4,5,6],"starts":[630,1350],"minutes":15
  }
];
const SERVERS = {"1101":"Siel","1102":"Nezekan","1103":"Vaizel","1104":"Kaisinel","1105":"Yustiel","1106":"Ariel","1107":"Fregion","1108":"Meslamtaeda","1109":"Hithanya","1110":"Nania","1111":"Tahabata","1112":"Luteros","1113":"Phernos","1114":"Daminu","1115":"Kasika","1116":"Bakarma","1117":"Tsenka","1118":"Kochi","1119":"Ishtar","1120":"Tiamat","1121":"Poeta","1122":"Verteron","1123":"Nathara","1124":"Talisra","1125":"Zumion","1126":"Nahid","1127":"Asahr","1128":"Caelid","1129":"Laveis","1130":"Perion","1131":"Dramata","1132":"Reda","1133":"Auldor","1134":"Vakron","1135":"Narun","1136":"Gartua","1137":"Chloris","1138":"Ione","1139":"Teina","1140":"Dymones","1141":"Bargott","1142":"Atheron","1143":"Ruthilis","1144":"Siliator","1145":"Idris","1146":"Satia","1147":"Estian","1148":"Rahu","1149":"Rhanman","1150":"Hebran","1201":"Siel","1202":"Nezekan","1203":"Vaizel","1204":"Kaisinel","1205":"Yustiel","1206":"Ariel","1207":"Fregion","1208":"Meslamtaeda","1209":"Hithanya","1210":"Nania","1211":"Tahabata","1212":"Luteros","1213":"Phernos","1214":"Daminu","1215":"Kasika","1216":"Bakarma","1217":"Tsenka","1218":"Kochi","1219":"Ishtar","1220":"Tiamat","1221":"Poeta","1222":"Verteron","1223":"Nathara","1224":"Talisra","1225":"Zumion","1226":"Nahid","1227":"Asahr","1228":"Caelid","1229":"Laveis","1230":"Perion","1231":"Dramata","1232":"Reda","1233":"Auldor","1234":"Vakron","1235":"Narun","1236":"Gartua","1237":"Chloris","1238":"Ione","1239":"Teina","1240":"Dymones","1241":"Bargott","1242":"Atheron","1243":"Ruthilis","1244":"Siliator","1245":"Idris","1246":"Satia","1247":"Estian","1248":"Rahu","1249":"Rhanman","1250":"Hebran","1301":"Siel","1302":"Nezekan","1303":"Vaizel","1304":"Kaisinel","1305":"Yustiel","1306":"Ariel","1307":"Fregion","1308":"Meslamtaeda","1309":"Hithanya","1310":"Nania","1311":"Tahabata","1312":"Luteros","1313":"Phernos","1314":"Daminu","1315":"Kasika","1316":"Bakarma","1317":"Tsenka","1318":"Kochi","1319":"Ishtar","1320":"Tiamat","1321":"Poeta","1322":"Verteron","1323":"Nathara","1324":"Talisra","1325":"Zumion","1326":"Nahid","1327":"Asahr","1328":"Caelid","1329":"Laveis","1330":"Perion","1331":"Dramata","1332":"Reda","1333":"Auldor","1334":"Vakron","1335":"Narun","1336":"Gartua","1337":"Chloris","1338":"Ione","1339":"Teina","1340":"Dymones","1341":"Bargott","1342":"Atheron","1343":"Ruthilis","1344":"Siliator","1345":"Idris","1346":"Satia","1347":"Estian","1348":"Rahu","1349":"Rhanman","1350":"Hebran","1401":"Siel","1402":"Nezekan","1403":"Vaizel","1404":"Kaisinel","1405":"Yustiel","1406":"Ariel","1407":"Fregion","1408":"Meslamtaeda","1409":"Hithanya","1410":"Nania","1411":"Tahabata","1412":"Luteros","1413":"Phernos","1414":"Daminu","1415":"Kasika","1416":"Bakarma","1417":"Tsenka","1418":"Kochi","1419":"Ishtar","1420":"Tiamat","1421":"Poeta","1422":"Verteron","1423":"Nathara","1424":"Talisra","1425":"Zumion","1426":"Nahid","1427":"Asahr","1428":"Caelid","1429":"Laveis","1430":"Perion","1431":"Dramata","1432":"Reda","1433":"Auldor","1434":"Vakron","1435":"Narun","1436":"Gartua","1437":"Chloris","1438":"Ione","1439":"Teina","1440":"Dymones","1441":"Bargott","1442":"Atheron","1443":"Ruthilis","1444":"Siliator","1445":"Idris","1446":"Satia","1447":"Estian","1448":"Rahu","1449":"Rhanman","1450":"Hebran","1501":"Siel","1502":"Nezekan","1503":"Vaizel","1504":"Kaisinel","1505":"Yustiel","1506":"Ariel","1507":"Fregion","1508":"Meslamtaeda","1509":"Hithanya","1510":"Nania","1511":"Tahabata","1512":"Luteros","1513":"Phernos","1514":"Daminu","1515":"Kasika","1516":"Bakarma","1517":"Tsenka","1518":"Kochi","1519":"Ishtar","1520":"Tiamat","1521":"Poeta","1522":"Verteron","1523":"Nathara","1524":"Talisra","1525":"Zumion","1526":"Nahid","1527":"Asahr","1528":"Caelid","1529":"Laveis","1530":"Perion","1531":"Dramata","1532":"Reda","1533":"Auldor","1534":"Vakron","1535":"Narun","1536":"Gartua","1537":"Chloris","1538":"Ione","1539":"Teina","1540":"Dymones","1541":"Bargott","1542":"Atheron","1543":"Ruthilis","1544":"Siliator","1545":"Idris","1546":"Satia","1547":"Estian","1548":"Rahu","1549":"Rhanman","1550":"Hebran","2101":"Israphel","2102":"Zikel","2103":"Triniel","2104":"Lumiel","2105":"Marchutan","2106":"Azphel","2107":"Ereshkigal","2108":"Beritra","2109":"Nemon","2110":"Hadala","2111":"Ludra","2112":"Ulgorn","2113":"Munin","2114":"Odar","2115":"Zemurru","2116":"Kromede","2117":"Quai","2118":"Baba","2119":"Fafnir","2120":"Indnath","2121":"Ishalgen","2122":"Altgard","2123":"Agnita","2124":"Atiel","2125":"Valdemar","2126":"Lagta","2127":"Gerod","2128":"Urd","2129":"Ecco","2130":"Giselle","2131":"Kashapa","2132":"Stof","2133":"Berk","2134":"Nuakum","2135":"Grisilla","2136":"Santras","2137":"Reuben","2138":"Hugo","2139":"Kraki","2140":"Hystan","2141":"Rathman","2142":"Sigebert","2143":"Nazmun","2144":"Gelcos","2145":"Paton","2146":"Pelleir","2147":"Elvida","2148":"Ketu","2149":"Pydeon","2150":"Notun","2201":"Israphel","2202":"Zikel","2203":"Triniel","2204":"Lumiel","2205":"Marchutan","2206":"Azphel","2207":"Ereshkigal","2208":"Beritra","2209":"Nemon","2210":"Hadala","2211":"Ludra","2212":"Ulgorn","2213":"Munin","2214":"Odar","2215":"Zemurru","2216":"Kromede","2217":"Quai","2218":"Baba","2219":"Fafnir","2220":"Indnath","2221":"Ishalgen","2222":"Altgard","2223":"Agnita","2224":"Atiel","2225":"Valdemar","2226":"Lagta","2227":"Gerod","2228":"Urd","2229":"Ecco","2230":"Giselle","2231":"Kashapa","2232":"Stof","2233":"Berk","2234":"Nuakum","2235":"Grisilla","2236":"Santras","2237":"Reuben","2238":"Hugo","2239":"Kraki","2240":"Hystan","2241":"Rathman","2242":"Sigebert","2243":"Nazmun","2244":"Gelcos","2245":"Paton","2246":"Pelleir","2247":"Elvida","2248":"Ketu","2249":"Pydeon","2250":"Notun","2301":"Israphel","2302":"Zikel","2303":"Triniel","2304":"Lumiel","2305":"Marchutan","2306":"Azphel","2307":"Ereshkigal","2308":"Beritra","2309":"Nemon","2310":"Hadala","2311":"Ludra","2312":"Ulgorn","2313":"Munin","2314":"Odar","2315":"Zemurru","2316":"Kromede","2317":"Quai","2318":"Baba","2319":"Fafnir","2320":"Indnath","2321":"Ishalgen","2322":"Altgard","2323":"Agnita","2324":"Atiel","2325":"Valdemar","2326":"Lagta","2327":"Gerod","2328":"Urd","2329":"Ecco","2330":"Giselle","2331":"Kashapa","2332":"Stof","2333":"Berk","2334":"Nuakum","2335":"Grisilla","2336":"Santras","2337":"Reuben","2338":"Hugo","2339":"Kraki","2340":"Hystan","2341":"Rathman","2342":"Sigebert","2343":"Nazmun","2344":"Gelcos","2345":"Paton","2346":"Pelleir","2347":"Elvida","2348":"Ketu","2349":"Pydeon","2350":"Notun","2401":"Israphel","2402":"Zikel","2403":"Triniel","2404":"Lumiel","2405":"Marchutan","2406":"Azphel","2407":"Ereshkigal","2408":"Beritra","2409":"Nemon","2410":"Hadala","2411":"Ludra","2412":"Ulgorn","2413":"Munin","2414":"Odar","2415":"Zemurru","2416":"Kromede","2417":"Quai","2418":"Baba","2419":"Fafnir","2420":"Indnath","2421":"Ishalgen","2422":"Altgard","2423":"Agnita","2424":"Atiel","2425":"Valdemar","2426":"Lagta","2427":"Gerod","2428":"Urd","2429":"Ecco","2430":"Giselle","2431":"Kashapa","2432":"Stof","2433":"Berk","2434":"Nuakum","2435":"Grisilla","2436":"Santras","2437":"Reuben","2438":"Hugo","2439":"Kraki","2440":"Hystan","2441":"Rathman","2442":"Sigebert","2443":"Nazmun","2444":"Gelcos","2445":"Paton","2446":"Pelleir","2447":"Elvida","2448":"Ketu","2449":"Pydeon","2450":"Notun","2501":"Israphel","2502":"Zikel","2503":"Triniel","2504":"Lumiel","2505":"Marchutan","2506":"Azphel","2507":"Ereshkigal","2508":"Beritra","2509":"Nemon","2510":"Hadala","2511":"Ludra","2512":"Ulgorn","2513":"Munin","2514":"Odar","2515":"Zemurru","2516":"Kromede","2517":"Quai","2518":"Baba","2519":"Fafnir","2520":"Indnath","2521":"Ishalgen","2522":"Altgard","2523":"Agnita","2524":"Atiel","2525":"Valdemar","2526":"Lagta","2527":"Gerod","2528":"Urd","2529":"Ecco","2530":"Giselle","2531":"Kashapa","2532":"Stof","2533":"Berk","2534":"Nuakum","2535":"Grisilla","2536":"Santras","2537":"Reuben","2538":"Hugo","2539":"Kraki","2540":"Hystan","2541":"Rathman","2542":"Sigebert","2543":"Nazmun","2544":"Gelcos","2545":"Paton","2546":"Pelleir","2547":"Elvida","2548":"Ketu","2549":"Pydeon","2550":"Notun"};
