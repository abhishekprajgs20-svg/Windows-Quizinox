// Built-in place sets for the Earth map quizzes: [name, hint, lat, lng]. Positions are city centres (good to a few km).
const T = s => s.trim().split('\n').map(l => { const [n, h, a, b] = l.split('|'); return { id: n, name: n, hint: h, lat: +a, lng: +b }; });
export const INDIA_CAPITALS = T(`
Itanagar|Capital of Arunachal Pradesh|27.08|93.61
Dispur|Capital of Assam|26.14|91.79
Patna|Capital of Bihar|25.59|85.14
Raipur|Capital of Chhattisgarh|21.25|81.63
Panaji|Capital of Goa|15.50|73.83
Gandhinagar|Capital of Gujarat|23.22|72.65
Chandigarh|Capital of Punjab and Haryana (a Union Territory)|30.73|76.78
Shimla|Capital of Himachal Pradesh|31.10|77.17
Ranchi|Capital of Jharkhand|23.34|85.31
Bengaluru|Capital of Karnataka|12.97|77.59
Thiruvananthapuram|Capital of Kerala|8.52|76.94
Bhopal|Capital of Madhya Pradesh|23.26|77.41
Mumbai|Capital of Maharashtra|19.08|72.88
Imphal|Capital of Manipur|24.82|93.94
Shillong|Capital of Meghalaya|25.57|91.88
Aizawl|Capital of Mizoram|23.73|92.72
Kohima|Capital of Nagaland|25.67|94.11
Bhubaneswar|Capital of Odisha|20.30|85.82
Jaipur|Capital of Rajasthan|26.91|75.79
Gangtok|Capital of Sikkim|27.33|88.61
Chennai|Capital of Tamil Nadu|13.08|80.27
Hyderabad|Capital of Telangana|17.39|78.49
Agartala|Capital of Tripura|23.83|91.28
Lucknow|Capital of Uttar Pradesh|26.85|80.95
Dehradun|Capital of Uttarakhand|30.32|78.03
Kolkata|Capital of West Bengal|22.57|88.36
Amaravati|Capital of Andhra Pradesh|16.51|80.52
Srinagar|Summer capital of Jammu and Kashmir|34.08|74.80
Leh|Capital of Ladakh|34.16|77.58
Delhi|National Capital Territory (New Delhi is India's capital)|28.61|77.21
Puducherry|Capital of Puducherry|11.93|79.83
Port Blair|Capital of Andaman and Nicobar Islands|11.62|92.73
Kavaratti|Capital of Lakshadweep|10.57|72.64
Daman|Capital of Dadra & Nagar Haveli and Daman & Diu|20.40|72.83
`);
export const WORLD_CAPITALS = T(`
Washington, D.C.|Capital of the United States|38.90|-77.04
Ottawa|Capital of Canada|45.42|-75.70
Mexico City|Capital of Mexico|19.43|-99.13
Brasília|Capital of Brazil|-15.79|-47.88
Buenos Aires|Capital of Argentina|-34.60|-58.38
Lima|Capital of Peru|-12.05|-77.04
Bogotá|Capital of Colombia|4.71|-74.07
Santiago|Capital of Chile|-33.45|-70.67
Caracas|Capital of Venezuela|10.48|-66.90
Quito|Capital of Ecuador|-0.18|-78.47
La Paz|Seat of government of Bolivia|-16.50|-68.15
London|Capital of the United Kingdom|51.51|-0.13
Paris|Capital of France|48.86|2.35
Berlin|Capital of Germany|52.52|13.40
Rome|Capital of Italy|41.90|12.50
Madrid|Capital of Spain|40.42|-3.70
Lisbon|Capital of Portugal|38.72|-9.14
Brussels|Capital of Belgium|50.85|4.35
Amsterdam|Capital of the Netherlands|52.37|4.90
Bern|Capital of Switzerland|46.95|7.45
Vienna|Capital of Austria|48.21|16.37
Warsaw|Capital of Poland|52.23|21.01
Prague|Capital of the Czech Republic|50.08|14.44
Budapest|Capital of Hungary|47.50|19.04
Athens|Capital of Greece|37.98|23.73
Stockholm|Capital of Sweden|59.33|18.07
Oslo|Capital of Norway|59.91|10.75
Helsinki|Capital of Finland|60.17|24.94
Copenhagen|Capital of Denmark|55.68|12.57
Dublin|Capital of Ireland|53.35|-6.26
Moscow|Capital of Russia|55.76|37.62
Kyiv|Capital of Ukraine|50.45|30.52
Ankara|Capital of Türkiye|39.93|32.86
Cairo|Capital of Egypt|30.04|31.24
Nairobi|Capital of Kenya|-1.29|36.82
Addis Ababa|Capital of Ethiopia|9.03|38.74
Abuja|Capital of Nigeria|9.08|7.40
Accra|Capital of Ghana|5.60|-0.19
Pretoria|Executive capital of South Africa|-25.75|28.19
Rabat|Capital of Morocco|34.02|-6.84
Algiers|Capital of Algeria|36.75|3.06
Tripoli|Capital of Libya|32.89|13.19
Khartoum|Capital of Sudan|15.50|32.56
Kinshasa|Capital of the Democratic Republic of the Congo|-4.44|15.27
Luanda|Capital of Angola|-8.84|13.23
Dodoma|Capital of Tanzania|-6.16|35.75
Harare|Capital of Zimbabwe|-17.83|31.05
Lusaka|Capital of Zambia|-15.39|28.32
Riyadh|Capital of Saudi Arabia|24.71|46.68
Tehran|Capital of Iran|35.69|51.39
Baghdad|Capital of Iraq|33.31|44.37
Kabul|Capital of Afghanistan|34.53|69.17
Islamabad|Capital of Pakistan|33.68|73.05
New Delhi|Capital of India|28.61|77.21
Dhaka|Capital of Bangladesh|23.81|90.41
Kathmandu|Capital of Nepal|27.72|85.32
Thimphu|Capital of Bhutan|27.47|89.64
Sri Jayawardenepura Kotte|Legislative capital of Sri Lanka|6.89|79.92
Malé|Capital of the Maldives|4.18|73.51
Naypyidaw|Capital of Myanmar|19.76|96.08
Bangkok|Capital of Thailand|13.76|100.50
Hanoi|Capital of Vietnam|21.03|105.85
Phnom Penh|Capital of Cambodia|11.56|104.92
Vientiane|Capital of Laos|17.97|102.60
Kuala Lumpur|Capital of Malaysia|3.14|101.69
Singapore|Capital of Singapore|1.35|103.82
Jakarta|Capital of Indonesia|-6.21|106.85
Manila|Capital of the Philippines|14.60|120.98
Beijing|Capital of China|39.90|116.41
Tokyo|Capital of Japan|35.68|139.69
Seoul|Capital of South Korea|37.57|126.98
Pyongyang|Capital of North Korea|39.04|125.76
Ulaanbaatar|Capital of Mongolia|47.89|106.91
Canberra|Capital of Australia|-35.28|149.13
Wellington|Capital of New Zealand|-41.29|174.78
Abu Dhabi|Capital of the United Arab Emirates|24.47|54.37
Doha|Capital of Qatar|25.29|51.53
Muscat|Capital of Oman|23.59|58.41
Tashkent|Capital of Uzbekistan|41.30|69.24
Astana|Capital of Kazakhstan|51.17|71.43
`);
