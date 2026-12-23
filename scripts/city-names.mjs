// OurAirports çoğu yerde şehir yerine ilçe/köy ya da İngilizce ad veriyor.
// Burada ekranda ve videoda görünecek adı IATA koduna göre düzeltiyoruz.
const raw = `
IST SAW:İstanbul|ADB:İzmir|YEI:Bursa|KZR:Kütahya|OGU:Ordu-Giresun|HTY:Hatay|COV:Adana-Mersin|DNZ:Denizli|TEQ:Tekirdağ|RZV:Rize-Artvin|EDO:Balıkesir (Edremit)|GZP:Gazipaşa-Alanya|YKO:Hakkâri|MZH:Amasya
ECN:Lefkoşa|LCA:Larnaka|PFO:Baf
LHR LGW STN LTN LCY SEN:Londra|EDI:Edinburgh|MAN:Manchester|BHX:Birmingham|LBA:Leeds|NCL:Newcastle|EMA:Nottingham|NOC:Knock|IOM:Man Adası|PIK:Glasgow (Prestwick)
CDG ORY BVA:Paris|LYS:Lyon|MRS:Marsilya|NCE:Nice|LIL:Lille|BOD:Bordeaux|TLS:Toulouse|MPL:Montpellier|BSL:Basel|SXB:Strazburg|GVA:Cenevre|ZRH:Zürih
BRU CRL:Brüksel|LUX:Lüksemburg|EIN:Eindhoven
MUC:Münih|CGN:Köln|NUE:Nürnberg|LEJ:Leipzig|FRA HHN:Frankfurt|HAJ:Hannover|FMO:Münster|PAD:Paderborn|NRN:Düsseldorf (Weeze)|FKB:Karlsruhe|KSF:Kassel
VIE:Viyana|GRZ:Graz|KLU:Klagenfurt|PRG:Prag|OSR:Ostrava|BUD:Budapeşte|WAW WMI:Varşova|KRK:Krakov|RZE:Rzeszów|SZZ:Szczecin|GDN:Gdansk
BEG:Belgrad|OTP BBU:Bükreş|SKP:Üsküp|OHD:Ohri|PRN:Priştine|TIA:Tiran|SJJ:Saraybosna|BNX:Banja Luka|TZL:Tuzla|ZAG:Zagreb|RJK:Rijeka|LJU:Ljubljana|SOF:Sofya|PDV:Filibe|BOJ:Burgaz|CND:Köstence|IAS:Yaş|TSR:Temeşvar|RMO:Kişinev
ATH:Atina|SKG:Selanik|RHO:Rodos|KGS:Kos|HER:Kandiye (Girit)|CHQ:Hanya (Girit)|CFU:Korfu|JTR:Santorini|JMK:Mikonos|ZTH:Zakintos|EFL:Kefalonya|MJT:Midilli|JKH:Sakız|SMI:Sisam|KVA:Kavala
FCO CIA:Roma|MXP LIN:Milano|BGY:Bergamo|VCE:Venedik|TSF:Treviso|NAP:Napoli|FLR:Floransa|TRN:Torino|GOA:Cenova|PSA:Pisa|VRN:Verona|OLB:Olbia|RMI:Rimini|TRS:Trieste|PEG:Perugia|SUF:Lamezia Terme|MLA:Malta
BCN:Barselona|SVQ:Sevilla|ALC:Alicante|OVD:Asturias|MAH:Menorca|RMU:Murcia|PMI:Palma|IBZ:İbiza|LPA:Gran Canaria|FUE:Fuerteventura|ACE:Lanzarote|LIS:Lizbon
ARN BMA NYO VST:Stockholm|CPH:Kopenhag|OSL TRF:Oslo|HEL:Helsinki|KRS:Kristiansand|EVE:Harstad-Narvik|FAE:Faroe Adaları|SCR:Sälen|OUL:Oulu|TMP:Tampere|KUO:Kuopio|VNO:Vilnius
SVO DME VKO ZIA:Moskova|LED:St. Petersburg|AER:Soçi|VVO:Vladivostok|MRV:Mineralnıye Vodı|SVX:Yekaterinburg|KZN:Kazan|MCX:Mahaçkale|GRV:Grozni|IAR:Yaroslavl
GYD:Bakü|GNJ:Gence|NAJ:Nahçıvan|TBS:Tiflis|BUS:Batum|KUT:Kutaisi|EVN:Erivan|LWN:Gümrü|ALA:Almatı|CIT:Çimkent|HSA:Türkistan|TAS:Taşkent|SKD:Semerkant|BHK:Buhara|UGC:Ürgenç|FRU BSZ:Bişkek|OSS:Oş|DYU:Duşanbe|LBD:Hucend|ASB:Aşkabat|TAZ:Daşoğuz|IKU:Issık Göl|KGF:Karaganda|SCO:Aktau
AUH:Abu Dabi|DXB DWC:Dubai|SHJ:Şarika|RKT:Resülhayme|DOH:Doha|BAH:Bahreyn|KWI:Kuveyt|MCT:Maskat|RUH:Riyad|JED:Cidde|MED:Medine|DMM:Dammam|TIF:Taif|AMM ADJ:Amman|AQJ:Akabe|BEY:Beyrut|DAM:Şam|ALP:Halep|BGW:Bağdat|EBL:Erbil|BSR:Basra|NJF:Necef|KIK:Kerkük|ISU:Süleymaniye|IKA THR:Tahran|TBZ:Tebriz|SYZ:Şiraz|IFN:İsfahan|MHD:Meşhed|TLV:Tel Aviv|SAH:Sana|KBL:Kabil|MZR:Mezar-ı Şerif|KDH:Kandahar|HEA:Herat
CAI SPX:Kahire|HBE:İskenderiye|LXR:Luksor|ASW:Asvan|HRG:Hurgada|SSH:Şarm El-Şeyh|TUN:Tunus|DJE:Cerbe|ALG:Cezayir|ORN:Oran|TLM:Tlemcen|GJL:Jijel|CZL:Konstantin|TIP MJI:Trablus|BEN:Bingazi|CMN:Kazablanka|RAK:Marakeş|TNG:Tanca|FEZ:Fes|AGA:Agadir|OUD:Oujda|NDR:Nador|BEM:Beni Mellal|TTU:Tetuan
ADD:Addis Ababa|MGQ:Mogadişu|KRT:Hartum|JIB:Cibuti|NDJ:Encemine|ZNZ:Zanzibar|JRO:Kilimanjaro|DAR:Darüsselam|MRU:Mauritius|SEZ:Seyşeller|RUN:Réunion|LLW:Lilongwe|SID:Sal|BVC:Boa Vista|DSS:Dakar|ROB:Monrovia|MSU:Maseru|NBJ LAD:Luanda|DZA:Mayotte|JNB HLA:Johannesburg|PLZ:Gqeberha
JFK EWR LGA:New York|IAD DCA:Washington|BWI:Baltimore|ORD MDW:Chicago|DFW DAL:Dallas|IAH HOU:Houston|SFO:San Francisco|LAX:Los Angeles|MIA:Miami|FLL:Fort Lauderdale|SEA:Seattle|CVG:Cincinnati|MSP:Minneapolis|DTW:Detroit|SLC:Salt Lake City|HNL:Honolulu|OGG:Maui|KOA:Kona|LIH:Kauai|YVR:Vancouver|YYZ YTZ:Toronto|YUL:Montréal|YOW:Ottawa|YYC:Calgary|YEG:Edmonton
MEX NLU TLC:Mexico City|HAV:Havana|VRA:Varadero|PTY:Panama|CUN:Cancún|GUA:Guatemala|SJO:San José|SJD:Los Cabos|BJX:León|XPL:Tegucigalpa|RTB:Roatán
GRU CGH:São Paulo|VCP:Campinas|GIG SDU:Rio de Janeiro|CNF PLU:Belo Horizonte|EZE AEP:Buenos Aires|MVD:Montevideo|CCS:Karakas|LPB:La Paz|BOG:Bogotá|IPC:Paskalya Adası|CAY:Cayenne|ANU:Antigua|PZO:Ciudad Guayana
HND NRT:Tokyo|KIX ITM:Osaka|NGO:Nagoya|IBR:Ibaraki|FSZ:Shizuoka|KCZ:Kochi|SDJ:Sendai|OKA:Okinawa|ICN GMP:Seul|MWX:Muan|YNY:Yangyang|CJU:Jeju|PEK PKX:Pekin|PVG SHA:Şanghay|CAN:Guangzhou|HKG:Hong Kong|MFM:Makao|TPE TSA:Taipei|KHH:Kaohsiung|RMQ:Taichung|TNN:Tainan|MZG:Penghu|UBN:Ulan Batur|FNJ:Pyongyang
SIN:Singapur|KUL SZB:Kuala Lumpur|DPS:Bali|LOP:Lombok|CGK HLP:Cakarta|KNO:Medan|BDJ:Banjarmasin|DJJ:Jayapura|MNL:Manila|CEB:Cebu|CRK:Angeles|KLO:Boracay (Kalibo)|TAG:Bohol|CGY:Cagayan de Oro|ILO:Iloilo|SGN:Ho Chi Minh|HAN:Hanoi|CXR:Nha Trang|DAD:Da Nang|PQC:Phu Quoc|HPH:Haiphong|KTI:Phnom Penh|SAI:Siem Reap|BKK DMK:Bangkok|USM:Koh Samui|UTP:Pattaya|HKT:Phuket
DEL DXN HDO:Delhi|BOM NMI:Mumbai|GOI GOX:Goa|HSR:Rajkot|IXB:Bagdogra|KTM:Katmandu|BWA:Lumbini|MLE:Maldivler (Malé)|CMB RML:Kolombo|DAC:Dakka|ISB:İslamabad|KHI:Karaçi|LHE:Lahor|PEW:Peşaver|GWD:Gwadar|HRI:Hambantota
SYD WSI:Sidney|MEL AVV:Melbourne|CNS:Cairns|OOL:Gold Coast|NAN:Nadi (Fiji)|SUV:Suva|GUM:Guam|CCK:Cocos Adaları|TNR:Antananarivo
`
export const cityNames = {}
for (const entry of raw.trim().split(/[|\n]/)) {
  const [codes, name] = entry.split(':')
  for (const c of codes.trim().split(' ')) cityNames[c] = name.trim()
}

// Aynı şehirdeki havalimanları arasında aramada öne çıkacaklar.
export const hubs = new Set(
  'IST ESB ADB AYT LHR CDG FRA MUC BER AMS BRU MAD BCN FCO MXP VIE ZRH CPH ARN OSL HEL ATH LIS WAW PRG BUD OTP SVO GYD TBS TAS ALA DXB DOH RUH JED CAI JFK IAD ORD LAX SFO MIA DFW IAH BOS ATL SEA YYZ YUL YVR MEX GRU GIG EZE BOG SCL LIM HND ICN PEK PVG HKG TPE SIN KUL BKK CGK MNL SGN HAN DEL BOM SYD MEL AKL JNB CPT NBO ADD LOS CMN IKA'.split(' '),
)
