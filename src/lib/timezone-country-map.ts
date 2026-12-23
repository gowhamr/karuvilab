/**
 * Authoritative ISO 3166-1 country codes (alpha-2, alpha-3, display & official names)
 * and IANA timezone-to-country mappings derived from tzdata zone.tab and ISO 3166-1.
 */

export type CountryMetaTuple = readonly [alpha3: string, name: string, aliases?: string];

export const ISO_COUNTRIES: Record<string, CountryMetaTuple> = {
  "AD": [
    "AND",
    "Andorra"
  ],
  "AE": [
    "ARE",
    "United Arab Emirates"
  ],
  "AF": [
    "AFG",
    "Afghanistan"
  ],
  "AG": [
    "ATG",
    "Antigua & Barbuda",
    "Antigua and Barbuda"
  ],
  "AI": [
    "AIA",
    "Anguilla"
  ],
  "AL": [
    "ALB",
    "Albania"
  ],
  "AM": [
    "ARM",
    "Armenia"
  ],
  "AO": [
    "AGO",
    "Angola"
  ],
  "AQ": [
    "ATA",
    "Antarctica"
  ],
  "AR": [
    "ARG",
    "Argentina"
  ],
  "AS": [
    "ASM",
    "American Samoa"
  ],
  "AT": [
    "AUT",
    "Austria"
  ],
  "AU": [
    "AUS",
    "Australia"
  ],
  "AW": [
    "ABW",
    "Aruba"
  ],
  "AX": [
    "ALA",
    "Åland Islands"
  ],
  "AZ": [
    "AZE",
    "Azerbaijan"
  ],
  "BA": [
    "BIH",
    "Bosnia & Herzegovina",
    "Bosnia and Herzegovina"
  ],
  "BB": [
    "BRB",
    "Barbados"
  ],
  "BD": [
    "BGD",
    "Bangladesh"
  ],
  "BE": [
    "BEL",
    "Belgium"
  ],
  "BF": [
    "BFA",
    "Burkina Faso"
  ],
  "BG": [
    "BGR",
    "Bulgaria"
  ],
  "BH": [
    "BHR",
    "Bahrain"
  ],
  "BI": [
    "BDI",
    "Burundi"
  ],
  "BJ": [
    "BEN",
    "Benin"
  ],
  "BL": [
    "BLM",
    "St. Barthélemy",
    "Saint Barthélemy"
  ],
  "BM": [
    "BMU",
    "Bermuda"
  ],
  "BN": [
    "BRN",
    "Brunei",
    "Brunei Darussalam"
  ],
  "BO": [
    "BOL",
    "Bolivia",
    "Bolivia, Plurinational State of"
  ],
  "BQ": [
    "BES",
    "Caribbean Netherlands",
    "Bonaire, Sint Eustatius and Saba"
  ],
  "BR": [
    "BRA",
    "Brazil"
  ],
  "BS": [
    "BHS",
    "Bahamas"
  ],
  "BT": [
    "BTN",
    "Bhutan"
  ],
  "BV": [
    "BVT",
    "Bouvet Island"
  ],
  "BW": [
    "BWA",
    "Botswana"
  ],
  "BY": [
    "BLR",
    "Belarus"
  ],
  "BZ": [
    "BLZ",
    "Belize"
  ],
  "CA": [
    "CAN",
    "Canada"
  ],
  "CC": [
    "CCK",
    "Cocos (Keeling) Islands"
  ],
  "CD": [
    "COD",
    "Congo - Kinshasa",
    "Congo, The Democratic Republic of the"
  ],
  "CF": [
    "CAF",
    "Central African Republic"
  ],
  "CG": [
    "COG",
    "Congo - Brazzaville",
    "Congo"
  ],
  "CH": [
    "CHE",
    "Switzerland"
  ],
  "CI": [
    "CIV",
    "Côte d’Ivoire",
    "Côte d'Ivoire"
  ],
  "CK": [
    "COK",
    "Cook Islands"
  ],
  "CL": [
    "CHL",
    "Chile"
  ],
  "CM": [
    "CMR",
    "Cameroon"
  ],
  "CN": [
    "CHN",
    "China"
  ],
  "CO": [
    "COL",
    "Colombia"
  ],
  "CR": [
    "CRI",
    "Costa Rica"
  ],
  "CU": [
    "CUB",
    "Cuba"
  ],
  "CV": [
    "CPV",
    "Cape Verde",
    "Cabo Verde"
  ],
  "CW": [
    "CUW",
    "Curaçao"
  ],
  "CX": [
    "CXR",
    "Christmas Island"
  ],
  "CY": [
    "CYP",
    "Cyprus"
  ],
  "CZ": [
    "CZE",
    "Czechia"
  ],
  "DE": [
    "DEU",
    "Germany"
  ],
  "DJ": [
    "DJI",
    "Djibouti"
  ],
  "DK": [
    "DNK",
    "Denmark"
  ],
  "DM": [
    "DMA",
    "Dominica"
  ],
  "DO": [
    "DOM",
    "Dominican Republic"
  ],
  "DZ": [
    "DZA",
    "Algeria"
  ],
  "EC": [
    "ECU",
    "Ecuador"
  ],
  "EE": [
    "EST",
    "Estonia"
  ],
  "EG": [
    "EGY",
    "Egypt"
  ],
  "EH": [
    "ESH",
    "Western Sahara"
  ],
  "ER": [
    "ERI",
    "Eritrea"
  ],
  "ES": [
    "ESP",
    "Spain"
  ],
  "ET": [
    "ETH",
    "Ethiopia"
  ],
  "FI": [
    "FIN",
    "Finland"
  ],
  "FJ": [
    "FJI",
    "Fiji"
  ],
  "FK": [
    "FLK",
    "Falkland Islands",
    "Falkland Islands (Malvinas)"
  ],
  "FM": [
    "FSM",
    "Micronesia",
    "Micronesia, Federated States of"
  ],
  "FO": [
    "FRO",
    "Faroe Islands"
  ],
  "FR": [
    "FRA",
    "France"
  ],
  "GA": [
    "GAB",
    "Gabon"
  ],
  "GB": [
    "GBR",
    "United Kingdom"
  ],
  "GD": [
    "GRD",
    "Grenada"
  ],
  "GE": [
    "GEO",
    "Georgia"
  ],
  "GF": [
    "GUF",
    "French Guiana"
  ],
  "GG": [
    "GGY",
    "Guernsey"
  ],
  "GH": [
    "GHA",
    "Ghana"
  ],
  "GI": [
    "GIB",
    "Gibraltar"
  ],
  "GL": [
    "GRL",
    "Greenland"
  ],
  "GM": [
    "GMB",
    "Gambia"
  ],
  "GN": [
    "GIN",
    "Guinea"
  ],
  "GP": [
    "GLP",
    "Guadeloupe"
  ],
  "GQ": [
    "GNQ",
    "Equatorial Guinea"
  ],
  "GR": [
    "GRC",
    "Greece"
  ],
  "GS": [
    "SGS",
    "South Georgia & South Sandwich Islands",
    "South Georgia and the South Sandwich Islands"
  ],
  "GT": [
    "GTM",
    "Guatemala"
  ],
  "GU": [
    "GUM",
    "Guam"
  ],
  "GW": [
    "GNB",
    "Guinea-Bissau"
  ],
  "GY": [
    "GUY",
    "Guyana"
  ],
  "HK": [
    "HKG",
    "Hong Kong SAR China",
    "Hong Kong"
  ],
  "HM": [
    "HMD",
    "Heard & McDonald Islands",
    "Heard Island and McDonald Islands"
  ],
  "HN": [
    "HND",
    "Honduras"
  ],
  "HR": [
    "HRV",
    "Croatia"
  ],
  "HT": [
    "HTI",
    "Haiti"
  ],
  "HU": [
    "HUN",
    "Hungary"
  ],
  "ID": [
    "IDN",
    "Indonesia"
  ],
  "IE": [
    "IRL",
    "Ireland"
  ],
  "IL": [
    "ISR",
    "Israel"
  ],
  "IM": [
    "IMN",
    "Isle of Man"
  ],
  "IN": [
    "IND",
    "India"
  ],
  "IO": [
    "IOT",
    "British Indian Ocean Territory"
  ],
  "IQ": [
    "IRQ",
    "Iraq"
  ],
  "IR": [
    "IRN",
    "Iran",
    "Iran, Islamic Republic of"
  ],
  "IS": [
    "ISL",
    "Iceland"
  ],
  "IT": [
    "ITA",
    "Italy"
  ],
  "JE": [
    "JEY",
    "Jersey"
  ],
  "JM": [
    "JAM",
    "Jamaica"
  ],
  "JO": [
    "JOR",
    "Jordan"
  ],
  "JP": [
    "JPN",
    "Japan"
  ],
  "KE": [
    "KEN",
    "Kenya"
  ],
  "KG": [
    "KGZ",
    "Kyrgyzstan"
  ],
  "KH": [
    "KHM",
    "Cambodia"
  ],
  "KI": [
    "KIR",
    "Kiribati"
  ],
  "KM": [
    "COM",
    "Comoros"
  ],
  "KN": [
    "KNA",
    "St. Kitts & Nevis",
    "Saint Kitts and Nevis"
  ],
  "KP": [
    "PRK",
    "North Korea",
    "Korea, Democratic People's Republic of"
  ],
  "KR": [
    "KOR",
    "South Korea",
    "Korea, Republic of"
  ],
  "KW": [
    "KWT",
    "Kuwait"
  ],
  "KY": [
    "CYM",
    "Cayman Islands"
  ],
  "KZ": [
    "KAZ",
    "Kazakhstan"
  ],
  "LA": [
    "LAO",
    "Laos",
    "Lao People's Democratic Republic"
  ],
  "LB": [
    "LBN",
    "Lebanon"
  ],
  "LC": [
    "LCA",
    "St. Lucia",
    "Saint Lucia"
  ],
  "LI": [
    "LIE",
    "Liechtenstein"
  ],
  "LK": [
    "LKA",
    "Sri Lanka"
  ],
  "LR": [
    "LBR",
    "Liberia"
  ],
  "LS": [
    "LSO",
    "Lesotho"
  ],
  "LT": [
    "LTU",
    "Lithuania"
  ],
  "LU": [
    "LUX",
    "Luxembourg"
  ],
  "LV": [
    "LVA",
    "Latvia"
  ],
  "LY": [
    "LBY",
    "Libya"
  ],
  "MA": [
    "MAR",
    "Morocco"
  ],
  "MC": [
    "MCO",
    "Monaco"
  ],
  "MD": [
    "MDA",
    "Moldova",
    "Moldova, Republic of"
  ],
  "ME": [
    "MNE",
    "Montenegro"
  ],
  "MF": [
    "MAF",
    "St. Martin",
    "Saint Martin (French part)"
  ],
  "MG": [
    "MDG",
    "Madagascar"
  ],
  "MH": [
    "MHL",
    "Marshall Islands"
  ],
  "MK": [
    "MKD",
    "North Macedonia"
  ],
  "ML": [
    "MLI",
    "Mali"
  ],
  "MM": [
    "MMR",
    "Myanmar (Burma)",
    "Myanmar"
  ],
  "MN": [
    "MNG",
    "Mongolia"
  ],
  "MO": [
    "MAC",
    "Macao SAR China",
    "Macao"
  ],
  "MP": [
    "MNP",
    "Northern Mariana Islands"
  ],
  "MQ": [
    "MTQ",
    "Martinique"
  ],
  "MR": [
    "MRT",
    "Mauritania"
  ],
  "MS": [
    "MSR",
    "Montserrat"
  ],
  "MT": [
    "MLT",
    "Malta"
  ],
  "MU": [
    "MUS",
    "Mauritius"
  ],
  "MV": [
    "MDV",
    "Maldives"
  ],
  "MW": [
    "MWI",
    "Malawi"
  ],
  "MX": [
    "MEX",
    "Mexico"
  ],
  "MY": [
    "MYS",
    "Malaysia"
  ],
  "MZ": [
    "MOZ",
    "Mozambique"
  ],
  "NA": [
    "NAM",
    "Namibia"
  ],
  "NC": [
    "NCL",
    "New Caledonia"
  ],
  "NE": [
    "NER",
    "Niger"
  ],
  "NF": [
    "NFK",
    "Norfolk Island"
  ],
  "NG": [
    "NGA",
    "Nigeria"
  ],
  "NI": [
    "NIC",
    "Nicaragua"
  ],
  "NL": [
    "NLD",
    "Netherlands"
  ],
  "NO": [
    "NOR",
    "Norway"
  ],
  "NP": [
    "NPL",
    "Nepal"
  ],
  "NR": [
    "NRU",
    "Nauru"
  ],
  "NU": [
    "NIU",
    "Niue"
  ],
  "NZ": [
    "NZL",
    "New Zealand"
  ],
  "OM": [
    "OMN",
    "Oman"
  ],
  "PA": [
    "PAN",
    "Panama"
  ],
  "PE": [
    "PER",
    "Peru"
  ],
  "PF": [
    "PYF",
    "French Polynesia"
  ],
  "PG": [
    "PNG",
    "Papua New Guinea"
  ],
  "PH": [
    "PHL",
    "Philippines"
  ],
  "PK": [
    "PAK",
    "Pakistan"
  ],
  "PL": [
    "POL",
    "Poland"
  ],
  "PM": [
    "SPM",
    "St. Pierre & Miquelon",
    "Saint Pierre and Miquelon"
  ],
  "PN": [
    "PCN",
    "Pitcairn Islands",
    "Pitcairn"
  ],
  "PR": [
    "PRI",
    "Puerto Rico"
  ],
  "PS": [
    "PSE",
    "Palestinian Territories",
    "Palestine, State of"
  ],
  "PT": [
    "PRT",
    "Portugal"
  ],
  "PW": [
    "PLW",
    "Palau"
  ],
  "PY": [
    "PRY",
    "Paraguay"
  ],
  "QA": [
    "QAT",
    "Qatar"
  ],
  "RE": [
    "REU",
    "Réunion"
  ],
  "RO": [
    "ROU",
    "Romania"
  ],
  "RS": [
    "SRB",
    "Serbia"
  ],
  "RU": [
    "RUS",
    "Russia",
    "Russian Federation"
  ],
  "RW": [
    "RWA",
    "Rwanda"
  ],
  "SA": [
    "SAU",
    "Saudi Arabia"
  ],
  "SB": [
    "SLB",
    "Solomon Islands"
  ],
  "SC": [
    "SYC",
    "Seychelles"
  ],
  "SD": [
    "SDN",
    "Sudan"
  ],
  "SE": [
    "SWE",
    "Sweden"
  ],
  "SG": [
    "SGP",
    "Singapore"
  ],
  "SH": [
    "SHN",
    "St. Helena",
    "Saint Helena, Ascension and Tristan da Cunha"
  ],
  "SI": [
    "SVN",
    "Slovenia"
  ],
  "SJ": [
    "SJM",
    "Svalbard & Jan Mayen",
    "Svalbard and Jan Mayen"
  ],
  "SK": [
    "SVK",
    "Slovakia"
  ],
  "SL": [
    "SLE",
    "Sierra Leone"
  ],
  "SM": [
    "SMR",
    "San Marino"
  ],
  "SN": [
    "SEN",
    "Senegal"
  ],
  "SO": [
    "SOM",
    "Somalia"
  ],
  "SR": [
    "SUR",
    "Suriname"
  ],
  "SS": [
    "SSD",
    "South Sudan"
  ],
  "ST": [
    "STP",
    "São Tomé & Príncipe",
    "Sao Tome and Principe"
  ],
  "SV": [
    "SLV",
    "El Salvador"
  ],
  "SX": [
    "SXM",
    "Sint Maarten",
    "Sint Maarten (Dutch part)"
  ],
  "SY": [
    "SYR",
    "Syria",
    "Syrian Arab Republic"
  ],
  "SZ": [
    "SWZ",
    "Eswatini"
  ],
  "TC": [
    "TCA",
    "Turks & Caicos Islands",
    "Turks and Caicos Islands"
  ],
  "TD": [
    "TCD",
    "Chad"
  ],
  "TF": [
    "ATF",
    "French Southern Territories"
  ],
  "TG": [
    "TGO",
    "Togo"
  ],
  "TH": [
    "THA",
    "Thailand"
  ],
  "TJ": [
    "TJK",
    "Tajikistan"
  ],
  "TK": [
    "TKL",
    "Tokelau"
  ],
  "TL": [
    "TLS",
    "Timor-Leste"
  ],
  "TM": [
    "TKM",
    "Turkmenistan"
  ],
  "TN": [
    "TUN",
    "Tunisia"
  ],
  "TO": [
    "TON",
    "Tonga"
  ],
  "TR": [
    "TUR",
    "Türkiye"
  ],
  "TT": [
    "TTO",
    "Trinidad & Tobago",
    "Trinidad and Tobago"
  ],
  "TV": [
    "TUV",
    "Tuvalu"
  ],
  "TW": [
    "TWN",
    "Taiwan",
    "Taiwan, Province of China"
  ],
  "TZ": [
    "TZA",
    "Tanzania",
    "Tanzania, United Republic of"
  ],
  "UA": [
    "UKR",
    "Ukraine"
  ],
  "UG": [
    "UGA",
    "Uganda"
  ],
  "UM": [
    "UMI",
    "U.S. Outlying Islands",
    "United States Minor Outlying Islands"
  ],
  "US": [
    "USA",
    "United States"
  ],
  "UY": [
    "URY",
    "Uruguay"
  ],
  "UZ": [
    "UZB",
    "Uzbekistan"
  ],
  "VA": [
    "VAT",
    "Vatican City",
    "Holy See (Vatican City State)"
  ],
  "VC": [
    "VCT",
    "St. Vincent & Grenadines",
    "Saint Vincent and the Grenadines"
  ],
  "VE": [
    "VEN",
    "Venezuela",
    "Venezuela, Bolivarian Republic of"
  ],
  "VG": [
    "VGB",
    "British Virgin Islands",
    "Virgin Islands, British"
  ],
  "VI": [
    "VIR",
    "U.S. Virgin Islands",
    "Virgin Islands, U.S."
  ],
  "VN": [
    "VNM",
    "Vietnam",
    "Viet Nam"
  ],
  "VU": [
    "VUT",
    "Vanuatu"
  ],
  "WF": [
    "WLF",
    "Wallis & Futuna",
    "Wallis and Futuna"
  ],
  "WS": [
    "WSM",
    "Samoa"
  ],
  "YE": [
    "YEM",
    "Yemen"
  ],
  "YT": [
    "MYT",
    "Mayotte"
  ],
  "ZA": [
    "ZAF",
    "South Africa"
  ],
  "ZM": [
    "ZMB",
    "Zambia"
  ],
  "ZW": [
    "ZWE",
    "Zimbabwe"
  ]
};

export const IANA_TZ_COUNTRY: Record<string, string> = {
  "Africa/Abidjan": "CI",
  "Africa/Accra": "GH",
  "Africa/Addis_Ababa": "ET",
  "Africa/Algiers": "DZ",
  "Africa/Asmara": "ER",
  "Africa/Asmera": "ER",
  "Africa/Bamako": "ML",
  "Africa/Bangui": "CF",
  "Africa/Banjul": "GM",
  "Africa/Bissau": "GW",
  "Africa/Blantyre": "MW",
  "Africa/Brazzaville": "CG",
  "Africa/Bujumbura": "BI",
  "Africa/Cairo": "EG",
  "Africa/Casablanca": "MA",
  "Africa/Ceuta": "ES",
  "Africa/Conakry": "GN",
  "Africa/Dakar": "SN",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Djibouti": "DJ",
  "Africa/Douala": "CM",
  "Africa/El_Aaiun": "EH",
  "Africa/Freetown": "SL",
  "Africa/Gaborone": "BW",
  "Africa/Harare": "ZW",
  "Africa/Johannesburg": "ZA",
  "Africa/Juba": "SS",
  "Africa/Kampala": "UG",
  "Africa/Khartoum": "SD",
  "Africa/Kigali": "RW",
  "Africa/Kinshasa": "CD",
  "Africa/Lagos": "NG",
  "Africa/Libreville": "GA",
  "Africa/Lome": "TG",
  "Africa/Luanda": "AO",
  "Africa/Lubumbashi": "CD",
  "Africa/Lusaka": "ZM",
  "Africa/Malabo": "GQ",
  "Africa/Maputo": "MZ",
  "Africa/Maseru": "LS",
  "Africa/Mbabane": "SZ",
  "Africa/Mogadishu": "SO",
  "Africa/Monrovia": "LR",
  "Africa/Nairobi": "KE",
  "Africa/Ndjamena": "TD",
  "Africa/Niamey": "NE",
  "Africa/Nouakchott": "MR",
  "Africa/Ouagadougou": "BF",
  "Africa/Porto-Novo": "BJ",
  "Africa/Sao_Tome": "ST",
  "Africa/Tripoli": "LY",
  "Africa/Tunis": "TN",
  "Africa/Windhoek": "NA",
  "America/Adak": "US",
  "America/Anchorage": "US",
  "America/Anguilla": "AI",
  "America/Antigua": "AG",
  "America/Araguaina": "BR",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Argentina/Catamarca": "AR",
  "America/Argentina/Cordoba": "AR",
  "America/Argentina/Jujuy": "AR",
  "America/Argentina/La_Rioja": "AR",
  "America/Argentina/Mendoza": "AR",
  "America/Argentina/Rio_Gallegos": "AR",
  "America/Argentina/Salta": "AR",
  "America/Argentina/San_Juan": "AR",
  "America/Argentina/San_Luis": "AR",
  "America/Argentina/Tucuman": "AR",
  "America/Argentina/Ushuaia": "AR",
  "America/Aruba": "AW",
  "America/Asuncion": "PY",
  "America/Atikokan": "CA",
  "America/Bahia": "BR",
  "America/Bahia_Banderas": "MX",
  "America/Barbados": "BB",
  "America/Belem": "BR",
  "America/Belize": "BZ",
  "America/Blanc-Sablon": "CA",
  "America/Boa_Vista": "BR",
  "America/Bogota": "CO",
  "America/Boise": "US",
  "America/Buenos_Aires": "AR",
  "America/Cambridge_Bay": "CA",
  "America/Campo_Grande": "BR",
  "America/Cancun": "MX",
  "America/Caracas": "VE",
  "America/Catamarca": "AR",
  "America/Cayenne": "GF",
  "America/Cayman": "KY",
  "America/Chicago": "US",
  "America/Chihuahua": "MX",
  "America/Ciudad_Juarez": "MX",
  "America/Coral_Harbour": "CA",
  "America/Cordoba": "AR",
  "America/Costa_Rica": "CR",
  "America/Coyhaique": "CL",
  "America/Creston": "CA",
  "America/Cuiaba": "BR",
  "America/Curacao": "CW",
  "America/Danmarkshavn": "GL",
  "America/Dawson": "CA",
  "America/Dawson_Creek": "CA",
  "America/Denver": "US",
  "America/Detroit": "US",
  "America/Dominica": "DM",
  "America/Edmonton": "CA",
  "America/Eirunepe": "BR",
  "America/El_Salvador": "SV",
  "America/Fort_Nelson": "CA",
  "America/Fortaleza": "BR",
  "America/Glace_Bay": "CA",
  "America/Godthab": "GL",
  "America/Goose_Bay": "CA",
  "America/Grand_Turk": "TC",
  "America/Grenada": "GD",
  "America/Guadeloupe": "GP",
  "America/Guatemala": "GT",
  "America/Guayaquil": "EC",
  "America/Guyana": "GY",
  "America/Halifax": "CA",
  "America/Havana": "CU",
  "America/Hermosillo": "MX",
  "America/Indiana/Indianapolis": "US",
  "America/Indiana/Knox": "US",
  "America/Indiana/Marengo": "US",
  "America/Indiana/Petersburg": "US",
  "America/Indiana/Tell_City": "US",
  "America/Indiana/Vevay": "US",
  "America/Indiana/Vincennes": "US",
  "America/Indiana/Winamac": "US",
  "America/Indianapolis": "US",
  "America/Inuvik": "CA",
  "America/Iqaluit": "CA",
  "America/Jamaica": "JM",
  "America/Jujuy": "AR",
  "America/Juneau": "US",
  "America/Kentucky/Louisville": "US",
  "America/Kentucky/Monticello": "US",
  "America/Kralendijk": "BQ",
  "America/La_Paz": "BO",
  "America/Lima": "PE",
  "America/Los_Angeles": "US",
  "America/Louisville": "US",
  "America/Lower_Princes": "SX",
  "America/Maceio": "BR",
  "America/Managua": "NI",
  "America/Manaus": "BR",
  "America/Marigot": "MF",
  "America/Martinique": "MQ",
  "America/Matamoros": "MX",
  "America/Mazatlan": "MX",
  "America/Mendoza": "AR",
  "America/Menominee": "US",
  "America/Merida": "MX",
  "America/Metlakatla": "US",
  "America/Mexico_City": "MX",
  "America/Miquelon": "PM",
  "America/Moncton": "CA",
  "America/Monterrey": "MX",
  "America/Montevideo": "UY",
  "America/Montserrat": "MS",
  "America/Nassau": "BS",
  "America/New_York": "US",
  "America/Nome": "US",
  "America/Noronha": "BR",
  "America/North_Dakota/Beulah": "US",
  "America/North_Dakota/Center": "US",
  "America/North_Dakota/New_Salem": "US",
  "America/Nuuk": "GL",
  "America/Ojinaga": "MX",
  "America/Panama": "PA",
  "America/Paramaribo": "SR",
  "America/Phoenix": "US",
  "America/Port_of_Spain": "TT",
  "America/Port-au-Prince": "HT",
  "America/Porto_Velho": "BR",
  "America/Puerto_Rico": "PR",
  "America/Punta_Arenas": "CL",
  "America/Rankin_Inlet": "CA",
  "America/Recife": "BR",
  "America/Regina": "CA",
  "America/Resolute": "CA",
  "America/Rio_Branco": "BR",
  "America/Santarem": "BR",
  "America/Santiago": "CL",
  "America/Santo_Domingo": "DO",
  "America/Sao_Paulo": "BR",
  "America/Scoresbysund": "GL",
  "America/Sitka": "US",
  "America/St_Barthelemy": "BL",
  "America/St_Johns": "CA",
  "America/St_Kitts": "KN",
  "America/St_Lucia": "LC",
  "America/St_Thomas": "VI",
  "America/St_Vincent": "VC",
  "America/Swift_Current": "CA",
  "America/Tegucigalpa": "HN",
  "America/Thule": "GL",
  "America/Tijuana": "MX",
  "America/Toronto": "CA",
  "America/Tortola": "VG",
  "America/Vancouver": "CA",
  "America/Whitehorse": "CA",
  "America/Winnipeg": "CA",
  "America/Yakutat": "US",
  "Antarctica/Casey": "AQ",
  "Antarctica/Davis": "AQ",
  "Antarctica/DumontDUrville": "AQ",
  "Antarctica/Macquarie": "AU",
  "Antarctica/Mawson": "AQ",
  "Antarctica/McMurdo": "AQ",
  "Antarctica/Palmer": "AQ",
  "Antarctica/Rothera": "AQ",
  "Antarctica/Syowa": "AQ",
  "Antarctica/Troll": "AQ",
  "Antarctica/Vostok": "AQ",
  "Arctic/Longyearbyen": "SJ",
  "Asia/Aden": "YE",
  "Asia/Almaty": "KZ",
  "Asia/Amman": "JO",
  "Asia/Anadyr": "RU",
  "Asia/Aqtau": "KZ",
  "Asia/Aqtobe": "KZ",
  "Asia/Ashgabat": "TM",
  "Asia/Atyrau": "KZ",
  "Asia/Baghdad": "IQ",
  "Asia/Bahrain": "BH",
  "Asia/Baku": "AZ",
  "Asia/Bangkok": "TH",
  "Asia/Barnaul": "RU",
  "Asia/Beirut": "LB",
  "Asia/Bishkek": "KG",
  "Asia/Brunei": "BN",
  "Asia/Calcutta": "IN",
  "Asia/Chita": "RU",
  "Asia/Colombo": "LK",
  "Asia/Damascus": "SY",
  "Asia/Dhaka": "BD",
  "Asia/Dili": "TL",
  "Asia/Dubai": "AE",
  "Asia/Dushanbe": "TJ",
  "Asia/Famagusta": "CY",
  "Asia/Gaza": "PS",
  "Asia/Hebron": "PS",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Hong_Kong": "HK",
  "Asia/Hovd": "MN",
  "Asia/Irkutsk": "RU",
  "Asia/Jakarta": "ID",
  "Asia/Jayapura": "ID",
  "Asia/Jerusalem": "IL",
  "Asia/Kabul": "AF",
  "Asia/Kamchatka": "RU",
  "Asia/Karachi": "PK",
  "Asia/Kathmandu": "NP",
  "Asia/Katmandu": "NP",
  "Asia/Khandyga": "RU",
  "Asia/Kolkata": "IN",
  "Asia/Krasnoyarsk": "RU",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Kuching": "MY",
  "Asia/Kuwait": "KW",
  "Asia/Macau": "MO",
  "Asia/Magadan": "RU",
  "Asia/Makassar": "ID",
  "Asia/Manila": "PH",
  "Asia/Muscat": "OM",
  "Asia/Nicosia": "CY",
  "Asia/Novokuznetsk": "RU",
  "Asia/Novosibirsk": "RU",
  "Asia/Omsk": "RU",
  "Asia/Oral": "KZ",
  "Asia/Phnom_Penh": "KH",
  "Asia/Pontianak": "ID",
  "Asia/Pyongyang": "KP",
  "Asia/Qatar": "QA",
  "Asia/Qostanay": "KZ",
  "Asia/Qyzylorda": "KZ",
  "Asia/Rangoon": "MM",
  "Asia/Riyadh": "SA",
  "Asia/Saigon": "VN",
  "Asia/Sakhalin": "RU",
  "Asia/Samarkand": "UZ",
  "Asia/Seoul": "KR",
  "Asia/Shanghai": "CN",
  "Asia/Singapore": "SG",
  "Asia/Srednekolymsk": "RU",
  "Asia/Taipei": "TW",
  "Asia/Tashkent": "UZ",
  "Asia/Tbilisi": "GE",
  "Asia/Tehran": "IR",
  "Asia/Thimphu": "BT",
  "Asia/Tokyo": "JP",
  "Asia/Tomsk": "RU",
  "Asia/Ulaanbaatar": "MN",
  "Asia/Urumqi": "CN",
  "Asia/Ust-Nera": "RU",
  "Asia/Vientiane": "LA",
  "Asia/Vladivostok": "RU",
  "Asia/Yakutsk": "RU",
  "Asia/Yangon": "MM",
  "Asia/Yekaterinburg": "RU",
  "Asia/Yerevan": "AM",
  "Atlantic/Azores": "PT",
  "Atlantic/Bermuda": "BM",
  "Atlantic/Canary": "ES",
  "Atlantic/Cape_Verde": "CV",
  "Atlantic/Faeroe": "FO",
  "Atlantic/Faroe": "FO",
  "Atlantic/Madeira": "PT",
  "Atlantic/Reykjavik": "IS",
  "Atlantic/South_Georgia": "GS",
  "Atlantic/St_Helena": "SH",
  "Atlantic/Stanley": "FK",
  "Australia/Adelaide": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Broken_Hill": "AU",
  "Australia/Darwin": "AU",
  "Australia/Eucla": "AU",
  "Australia/Hobart": "AU",
  "Australia/Lindeman": "AU",
  "Australia/Lord_Howe": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Perth": "AU",
  "Australia/Sydney": "AU",
  "Europe/Amsterdam": "NL",
  "Europe/Andorra": "AD",
  "Europe/Astrakhan": "RU",
  "Europe/Athens": "GR",
  "Europe/Belgrade": "RS",
  "Europe/Berlin": "DE",
  "Europe/Bratislava": "SK",
  "Europe/Brussels": "BE",
  "Europe/Bucharest": "RO",
  "Europe/Budapest": "HU",
  "Europe/Busingen": "DE",
  "Europe/Chisinau": "MD",
  "Europe/Copenhagen": "DK",
  "Europe/Dublin": "IE",
  "Europe/Gibraltar": "GI",
  "Europe/Guernsey": "GG",
  "Europe/Helsinki": "FI",
  "Europe/Isle_of_Man": "IM",
  "Europe/Istanbul": "TR",
  "Europe/Jersey": "JE",
  "Europe/Kaliningrad": "RU",
  "Europe/Kiev": "UA",
  "Europe/Kirov": "RU",
  "Europe/Kyiv": "UA",
  "Europe/Lisbon": "PT",
  "Europe/Ljubljana": "SI",
  "Europe/London": "GB",
  "Europe/Luxembourg": "LU",
  "Europe/Madrid": "ES",
  "Europe/Malta": "MT",
  "Europe/Mariehamn": "AX",
  "Europe/Minsk": "BY",
  "Europe/Monaco": "MC",
  "Europe/Moscow": "RU",
  "Europe/Oslo": "NO",
  "Europe/Paris": "FR",
  "Europe/Podgorica": "ME",
  "Europe/Prague": "CZ",
  "Europe/Riga": "LV",
  "Europe/Rome": "IT",
  "Europe/Samara": "RU",
  "Europe/San_Marino": "SM",
  "Europe/Sarajevo": "BA",
  "Europe/Saratov": "RU",
  "Europe/Simferopol": "UA",
  "Europe/Skopje": "MK",
  "Europe/Sofia": "BG",
  "Europe/Stockholm": "SE",
  "Europe/Tallinn": "EE",
  "Europe/Tirane": "AL",
  "Europe/Ulyanovsk": "RU",
  "Europe/Vaduz": "LI",
  "Europe/Vatican": "VA",
  "Europe/Vienna": "AT",
  "Europe/Vilnius": "LT",
  "Europe/Volgograd": "RU",
  "Europe/Warsaw": "PL",
  "Europe/Zagreb": "HR",
  "Europe/Zurich": "CH",
  "Indian/Antananarivo": "MG",
  "Indian/Chagos": "IO",
  "Indian/Christmas": "CX",
  "Indian/Cocos": "CC",
  "Indian/Comoro": "KM",
  "Indian/Kerguelen": "TF",
  "Indian/Mahe": "SC",
  "Indian/Maldives": "MV",
  "Indian/Mauritius": "MU",
  "Indian/Mayotte": "YT",
  "Indian/Reunion": "RE",
  "Pacific/Apia": "WS",
  "Pacific/Auckland": "NZ",
  "Pacific/Bougainville": "PG",
  "Pacific/Chatham": "NZ",
  "Pacific/Chuuk": "FM",
  "Pacific/Easter": "CL",
  "Pacific/Efate": "VU",
  "Pacific/Enderbury": "KI",
  "Pacific/Fakaofo": "TK",
  "Pacific/Fiji": "FJ",
  "Pacific/Funafuti": "TV",
  "Pacific/Galapagos": "EC",
  "Pacific/Gambier": "PF",
  "Pacific/Guadalcanal": "SB",
  "Pacific/Guam": "GU",
  "Pacific/Honolulu": "US",
  "Pacific/Kanton": "KI",
  "Pacific/Kiritimati": "KI",
  "Pacific/Kosrae": "FM",
  "Pacific/Kwajalein": "MH",
  "Pacific/Majuro": "MH",
  "Pacific/Marquesas": "PF",
  "Pacific/Midway": "UM",
  "Pacific/Nauru": "NR",
  "Pacific/Niue": "NU",
  "Pacific/Norfolk": "NF",
  "Pacific/Noumea": "NC",
  "Pacific/Pago_Pago": "AS",
  "Pacific/Palau": "PW",
  "Pacific/Pitcairn": "PN",
  "Pacific/Pohnpei": "FM",
  "Pacific/Ponape": "FM",
  "Pacific/Port_Moresby": "PG",
  "Pacific/Rarotonga": "CK",
  "Pacific/Saipan": "MP",
  "Pacific/Tahiti": "PF",
  "Pacific/Tarawa": "KI",
  "Pacific/Tongatapu": "TO",
  "Pacific/Truk": "FM",
  "Pacific/Wake": "UM",
  "Pacific/Wallis": "WF"
};
