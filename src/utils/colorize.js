import { pickShare } from './mix';

export const PALETTES = {
  // ── Brands ───────────────────────────────────────────────
  'Ade Mills': ['#4d34d3', '#8272dc', '#adeeee', '#53565a', '#141318', '#ECE9E2'],

  // Global brands
  'Google':      ['#4285F4', '#EA4335', '#FBBC05', '#34A853', '#F1F3F4', '#202124'],
  'Coca-Cola':   ['#F40009', '#CC0000', '#990000', '#1A1A1A', '#C4C4C4', '#FFFFFF'],
  "McDonald's":  ['#FFC72C', '#DA291C', '#BD8B13', '#27251F', '#FFF4CE', '#FFFFFF'],
  'IKEA':        ['#0058A3', '#FFDA1A', '#005299', '#111111', '#CCE0F5', '#FFFFFF'],
  'Spotify':     ['#1DB954', '#158A3E', '#191414', '#535353', '#B3B3B3', '#FFFFFF'],
  'Netflix':     ['#E50914', '#B20710', '#6B0000', '#141414', '#000000', '#FFFFFF'],
  'Instagram':   ['#833AB4', '#E1306C', '#F77737', '#FCAF45', '#405DE6', '#262626'],
  'Starbucks':   ['#00704A', '#1E3932', '#006241', '#CBA258', '#D4E9E2', '#FFFFFF'],
  'Amazon':      ['#FF9900', '#E47911', '#232F3E', '#146EB4', '#F3F3F3', '#FFFFFF'],
  'Apple':       ['#1D1D1F', '#86868B', '#F5F5F7', '#0071E3', '#FF375F', '#30D158'],
  'Nike':        ['#111111', '#FFFFFF', '#FA5400', '#CFFF04', '#444444', '#888888'],
  'Ferrari':     ['#D40000', '#9E0000', '#FFD04B', '#1A1A1A', '#C0C0C0', '#FFFFFF'],
  'Lego':        ['#E3000B', '#FFD700', '#006DB7', '#00A650', '#1A1A1A', '#FFFFFF'],
  'Pepsi':       ['#0061A1', '#E31837', '#004B87', '#C8102E', '#D8D8D8', '#FFFFFF'],
  'Twitter':     ['#1DA1F2', '#14171A', '#657786', '#AAB8C2', '#E1E8ED', '#FFFFFF'],

  // ── Originals ────────────────────────────────────────────
  Vibrant:  ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD'],
  Bold:     ['#E63946', '#457B9D', '#2A9D8F', '#E9C46A', '#F4A261', '#264653'],
  Pastel:   ['#FFB3BA', '#FFDFBA', '#FFFFBA', '#BAFFC9', '#BAE1FF', '#E8BAFF'],
  Earth:    ['#8B4513', '#D2691E', '#CD853F', '#A0522D', '#BC8F5F', '#F5DEB3'],
  Nordic:   ['#2E4057', '#048A81', '#54C6EB', '#8EE3EF', '#EEF5DB', '#3A86FF'],
  Sunset:   ['#FF3D00', '#FF6E40', '#FF9100', '#FFAB40', '#FFD740', '#FF6D00'],
  Forest:   ['#1B4332', '#2D6A4F', '#40916C', '#52B788', '#74C69D', '#95D5B2'],
  Mono:     ['#1a1a1a', '#404040', '#666666', '#8C8C8C', '#B3B3B3', '#D9D9D9'],
  Candy:    ['#FF6EB4', '#FF9CC2', '#B5E8FF', '#FFE066', '#A8F0C8', '#FF8FAB'],
  Jewel:    ['#7B2D8B', '#C41E3A', '#006B5E', '#1A3A8A', '#C8A84B', '#2E8B57'],
  Slate:    ['#3A4A5A', '#6A7A8A', '#9AAAB8', '#C0D0DC', '#E0E8F0', '#F5F8FA'],
  // San Antonio Spurs — current black + silver, plus retro fuchsia/teal/orange (1989–2002)
  Spurs:    ['#000000', '#C4CED4', '#8D9093', '#EF426F', '#00B2A9', '#FF8200'],

  // ── Art movements & decades ──────────────────────────────
  Synthwave:    ['#0d0221', '#261447', '#ff2975', '#f222ff', '#00b4d8', '#2de2e6'],
  Vaporwave:    ['#ff71ce', '#b967ff', '#05ffa1', '#01cdfe', '#fffb96', '#ff6e92'],
  'Neon 80s':   ['#ff0080', '#ff8c00', '#ffee00', '#00ff41', '#00b4ff', '#bf00ff'],
  'Miami 80s':  ['#ff6eb4', '#00b4d8', '#fdfd96', '#77dd77', '#ffb347', '#c5a3ff'],
  'Grunge 90s': ['#2d2d2d', '#5a4a42', '#8b7355', '#b5a642', '#6b8e23', '#c4a882'],
  'Pop 90s':    ['#ff6663', '#feb144', '#fdff8b', '#9ee09e', '#9ec1cf', '#cc99c9'],
  'Groovy 70s': ['#c5602e', '#e8923a', '#f2c44e', '#8c9e3e', '#8b6914', '#d4874e'],
  Disco:        ['#c8531a', '#d4a017', '#f0c14b', '#8b6914', '#4a2c0a', '#e8d5a0'],
  'Art Deco':   ['#1a1a1a', '#d4af37', '#b8860b', '#f5f0e0', '#8b7355', '#2c2c2c'],
  Bauhaus:      ['#000000', '#e63329', '#2356ae', '#f9c825', '#ffffff', '#808080'],
  'Pop Art':    ['#ff0000', '#ffff00', '#0000ff', '#ff69b4', '#00cc44', '#ff6600'],
  Postmodern:   ['#ff3366', '#33ccff', '#ffcc00', '#9966ff', '#ff6600', '#00ff99'],
  Minimalist:   ['#f5f5f0', '#ddd8cc', '#a09880', '#50483c', '#1e1c18', '#c4a882'],
  Brutalist:    ['#000000', '#ffffff', '#ff0000', '#0055ff', '#ffdd00', '#555555'],
  Urban:        ['#2b2d42', '#8d99ae', '#ef233c', '#fcbf49', '#edf2f4', '#d90429'],
  Memphis:      ['#ff6b6b', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#073b4c'],
  Cyberpunk:    ['#0d0d0d', '#ff003c', '#00ff9c', '#00b4ff', '#ff9000', '#7b2fff'],
  'Lo-Fi':      ['#f8c8a0', '#e8a87c', '#c87856', '#9a5c38', '#5c3720', '#f0e0d0'],
  Kodachrome:   ['#d64e2a', '#e8923a', '#f5c842', '#4a8a3c', '#2b5a8c', '#9c3a2a'],
  Cassette:     ['#e8e0d0', '#c8c0b0', '#8a8070', '#404038', '#c04020', '#208090'],
  'Art Nouveau': ['#4A6741', '#8B9E30', '#D4B862', '#8B6914', '#5A3E1A', '#C4A464'],
  Psychedelic:   ['#FF1493', '#FFFF00', '#00FF7F', '#FF4500', '#9400D3', '#00BFFF'],
  'Mod 60s':     ['#CC0033', '#FF6600', '#FFCC00', '#009933', '#0055CC', '#FFFFFF'],
  Rockabilly:    ['#CC1A1A', '#0A3A6B', '#F5E8C0', '#4A4A4A', '#E8D080', '#8B6914'],
  'New Wave':    ['#1A0A3A', '#CC0088', '#0044CC', '#00CCCC', '#FFD700', '#FFFFFF'],
  'Glam Rock':   ['#CC0066', '#D4A800', '#0A0A2A', '#8B0066', '#EE88BB', '#F5E8D0'],

  // ── Popular / trending ───────────────────────────────────
  // Full-spectrum rainbow
  Rainbow:  ['#EE4035', '#F37736', '#FDF498', '#7BC043', '#0392CF', '#CC2299'],
  // Bold UI primaries (inspired by Metro / Material palettes)
  Metro:    ['#D11141', '#00B159', '#00AEDB', '#F37735', '#FFC425', '#7B2FBE'],
  // Classic deep-ocean blues
  Ocean:    ['#011F4B', '#03396C', '#005B96', '#6497B1', '#B3CDE0', '#E8F4F8'],
  // Purple cosmic — dark violet into warm gold
  Cosmic:   ['#2E003E', '#3D1E6D', '#8874A3', '#C5A3D1', '#F6CD61', '#FE8A71'],
  // Coffee-shop warm browns
  Cafe:     ['#3C2F2F', '#4B3832', '#854442', '#BE9B7B', '#FFF4E6', '#E8D5B7'],
  // Soft botanical pastels (distinct from the lighter Pastel palette)
  Garden:   ['#88D8B0', '#A8E6CF', '#DCEDC1', '#FFD3B6', '#FFAAA5', '#FF8B94'],
  // Warm tropical beach
  Tropical: ['#45B29D', '#96CEB4', '#FFEEAD', '#FFCC5C', '#FF6F69', '#FF9966'],
  // Dark moody night — deep navy into hot pink
  Midnight: ['#1A1A2E', '#16213E', '#0F3460', '#533483', '#E94560', '#F5A623'],
  // Autumn harvest — rust, amber, teal accent
  Harvest:  ['#4F372D', '#CC2A36', '#EB6841', '#EDC951', '#00A0B0', '#BEE5D3'],
  // Classic preppy navy
  Navy:     ['#1E1F26', '#283655', '#4D648D', '#7395AE', '#D0E1F9', '#FFFFFF'],
  // Purple dusk bleeding into amber
  Dusk:     ['#2D1B69', '#8E44AD', '#E74C3C', '#E67E22', '#F39C12', '#F8C471'],
  // Deep cherry reds into blush
  Cherry:   ['#8B0A1A', '#C41230', '#E83050', '#FF8099', '#FFD0D8', '#FFFFFF'],
  // Cold iceberg blues
  Glacier:  ['#103060', '#2060A0', '#4090C0', '#80C0E0', '#C0E0F0', '#E8F4F8'],

  // ── NBA Current (30 teams) ───────────────────────────────
  Hawks:         ['#E03A3E', '#C1D32F', '#26282A', '#000000', '#FFFFFF', '#A02028'],
  Celtics:       ['#007A33', '#BA9653', '#963821', '#000000', '#FFFFFF', '#004F20'],
  Nets:          ['#000000', '#FFFFFF', '#444444', '#888888', '#BBBBBB', '#1A1A1A'],
  Hornets:       ['#1D1160', '#00788C', '#A1A1A4', '#FFFFFF', '#140B40', '#005A6B'],
  Bulls:         ['#CE1141', '#000000', '#FFFFFF', '#9E1030', '#D4D4D4', '#600010'],
  Cavaliers:     ['#860038', '#041E42', '#FDBB30', '#000000', '#FFFFFF', '#680028'],
  Mavericks:     ['#00538C', '#002B5E', '#B8C4CA', '#000000', '#FFFFFF', '#003A6A'],
  Nuggets:       ['#0E2240', '#FEC524', '#8B2131', '#1D428A', '#FFFFFF', '#C8A020'],
  Pistons:       ['#C8102E', '#1D42BA', '#BEC0C2', '#002D62', '#FFFFFF', '#8A0018'],
  Warriors:      ['#1D428A', '#FFC72C', '#000000', '#FFFFFF', '#002060', '#D4A820'],
  Rockets:       ['#CE1141', '#000000', '#C4CED4', '#FFFFFF', '#9E1030', '#A0A8B0'],
  Pacers:        ['#002D62', '#FDBB30', '#BEC0C2', '#000000', '#FFFFFF', '#001840'],
  Clippers:      ['#C8102E', '#1D428A', '#BEC0C2', '#000000', '#FFFFFF', '#8A0018'],
  Lakers:        ['#552583', '#FDB927', '#000000', '#FFFFFF', '#3A1A6B', '#C8941E'],
  Grizzlies:     ['#5D76A9', '#12173F', '#F5B112', '#707271', '#FFFFFF', '#3A5080'],
  Heat:          ['#98002E', '#F9A01B', '#000000', '#FFFFFF', '#700020', '#C88010'],
  Bucks:         ['#00471B', '#EEE1C6', '#0077C0', '#000000', '#FFFFFF', '#003010'],
  Wolves:        ['#0C2340', '#236192', '#9EA2A2', '#78BE20', '#FFFFFF', '#1A4060'],
  Pelicans:      ['#0C2340', '#C8102E', '#85714D', '#FFFFFF', '#001830', '#A08030'],
  Knicks:        ['#006BB6', '#F58426', '#BEC0C2', '#000000', '#FFFFFF', '#003F7E'],
  Thunder:       ['#007AC1', '#EF3B24', '#002D62', '#FDBB30', '#FFFFFF', '#005A90'],
  Magic:         ['#0077C0', '#C4CED4', '#000000', '#FFFFFF', '#005490', '#A0B0C0'],
  '76ers':       ['#006BB6', '#ED174C', '#002B5C', '#C4CED4', '#FFFFFF', '#001E4A'],
  Suns:          ['#1D1160', '#E56020', '#63727A', '#000000', '#FFFFFF', '#F9AD1B'],
  Blazers:       ['#E03A3E', '#000000', '#FFFFFF', '#BA0C2F', '#AAAAAA', '#D4D4D4'],
  Kings:         ['#5A2D81', '#63727A', '#000000', '#FFFFFF', '#3D1F5B', '#888888'],
  Raptors:       ['#CE1141', '#000000', '#A1A1A4', '#B4975A', '#FFFFFF', '#8C0D2E'],
  Jazz:          ['#002B5C', '#00471B', '#F9A01B', '#000000', '#FFFFFF', '#A0B030'],
  Wizards:       ['#002B5C', '#E31837', '#C4CED4', '#000000', '#FFFFFF', '#001A3A'],

  // ── NBA Retro / Historic / City ──────────────────────────
  // New Jersey Nets (1997–2012) — red/navy before the Brooklyn rebrand
  'NJ Nets':         ['#002A60', '#CD1041', '#777D84', '#C6CFD4', '#FFFFFF', '#001840'],
  // Original Charlotte Hornets (1988–2002) — true teal & purple
  'Hornets Classic': ['#280071', '#00B2D4', '#D4AF37', '#000000', '#FFFFFF', '#008FA0'],
  // Utah Jazz mountain era (1985–96) — navy, forest green, gold
  'Jazz Classic':    ['#002060', '#2A6F30', '#FFB81C', '#FFFFFF', '#001040', '#1A5020'],
  // Milwaukee Bucks deer era (1968–93) — forest green & maroon
  'Bucks Classic':   ['#00471B', '#A50034', '#C8AA64', '#FFFFFF', '#003010', '#780028'],
  // Miami Heat Vice City editions (2018–present)
  'Heat Vice':       ['#000000', '#F0548B', '#98D0D0', '#BEA865', '#1A1A1A', '#E8A0C0'],
  // Denver Nuggets rainbow skyline (1981–93)
  'Nuggets Rainbow': ['#0E2240', '#4FA8D5', '#FDB927', '#8B2131', '#FEC524', '#FFFFFF'],
  // Seattle SuperSonics final era (2001–08)
  SuperSonics:       ['#00653A', '#FFC200', '#FFFFFF', '#004A28', '#D4A000', '#002818'],
  // SuperSonics bold alternate era (1995–2001) — teal, red, bronze
  'Sonics 95-01':    ['#173F35', '#9E2A2F', '#FFA300', '#8B634B', '#FFFFFF', '#0F2820'],
  // Vancouver Grizzlies (1995–2001) — teal, copper, navy
  'Van Grizzlies':   ['#00B2A9', '#BA8F62', '#002B5C', '#FFFFFF', '#008A80', '#9A7040'],
  // Toronto Raptors dino era (1995–2008) — purple & red
  'Raptors Classic': ['#753BBD', '#CE1141', '#8A8D8F', '#000000', '#FFFFFF', '#5A28A0'],
  // Dallas Mavericks original green era (1980–92)
  'Mavs Classic':    ['#007041', '#002B5E', '#B8C4CA', '#FFFFFF', '#004A28', '#D4D4D4'],
  // Indiana Pacers ABA era — vibrant gold & blue
  'Pacers ABA':      ['#BF9B30', '#001F70', '#FFFFFF', '#8A7020', '#000F50', '#D4B840'],

  // ── NCAA Football (Top 10) ────────────────────────────────
  Alabama:           ['#9E1B32', '#FFFFFF', '#828A8F', '#6D1220', '#BFC0BF', '#1A1A1A'],
  'Ohio State':      ['#BB0000', '#666666', '#FFFFFF', '#8B0000', '#E8E8E8', '#2A2A2A'],
  Georgia:           ['#BA0C2F', '#000000', '#FFFFFF', '#808080', '#850A22', '#E0E0E0'],
  Michigan:          ['#FFCB05', '#00274C', '#FFFFFF', '#001A38', '#D4A700', '#5A8AA8'],
  'Notre Dame':      ['#0C2340', '#AE9142', '#FFFFFF', '#071528', '#D4B862', '#B0C0D0'],
  Clemson:           ['#F66733', '#522D80', '#FFFFFF', '#C44D1A', '#3A1F58', '#F5F0E8'],
  Texas:             ['#BF5700', '#FFFFFF', '#1A1A1A', '#8F4000', '#D4956A', '#F5E8D8'],
  'Penn State':      ['#041E42', '#FFFFFF', '#009CDE', '#020F28', '#A0A8B0', '#6A7A88'],
  LSU:               ['#461D7C', '#FDD023', '#FFFFFF', '#2D1050', '#EAC010', '#888888'],
  Oklahoma:          ['#841617', '#F5E6C8', '#FFFFFF', '#5A0F10', '#C4A060', '#888888'],

  // ── NCAA Basketball (Top 10) ──────────────────────────────
  Kentucky:          ['#0033A0', '#FFFFFF', '#C0C0C0', '#00227A', '#6699CC', '#3A3A3A'],
  Duke:              ['#003087', '#FFFFFF', '#000000', '#001F5B', '#4A74B0', '#AAAAAA'],
  Kansas:            ['#E8000D', '#0051A5', '#FFFFFF', '#A80000', '#FFC82D', '#003A7A'],
  UNC:               ['#4B9CD3', '#13294B', '#FFFFFF', '#0C1E38', '#7ABDE0', '#C0C8D0'],
  UCLA:              ['#2D68C4', '#FFB81C', '#FFFFFF', '#1A4A8A', '#D49600', '#E8F0F8'],
  UConn:             ['#002868', '#FFFFFF', '#4791D2', '#001840', '#B0B8C8', '#6A7888'],
  Gonzaga:           ['#041C2C', '#C8102E', '#FFFFFF', '#021018', '#8A0B1F', '#D0D0D0'],
  Indiana:           ['#990000', '#DFBE85', '#FFFFFF', '#660000', '#C4A060', '#8B6030'],
  'Michigan State':  ['#18453B', '#FFFFFF', '#2D7060', '#0D2D22', '#4A9080', '#F0F0E8'],
  Syracuse:          ['#D44500', '#002147', '#FFFFFF', '#9A3A00', '#001030', '#A0A0A0'],
  'Arizona State':   ['#8C1D40', '#FFC627', '#5C1130', '#000000', '#FFD96A', '#FFFFFF'],

  // ── NFL (12 teams) ────────────────────────────────────────
  Cowboys:           ['#003594', '#869397', '#FFFFFF', '#002060', '#606870', '#C0C8CC'],
  Packers:           ['#203731', '#FFB612', '#FFFFFF', '#14261F', '#C88A00', '#E8D080'],
  Steelers:          ['#101820', '#FFB612', '#A5ACAF', '#000000', '#D4D4D4', '#2A2A2A'],
  '49ers':           ['#AA0000', '#B3995D', '#FFFFFF', '#780000', '#D4BC7C', '#1A1A1A'],
  Chiefs:            ['#E31837', '#FFB612', '#FFFFFF', '#A01028', '#C88A00', '#1A1A1A'],
  Bears:             ['#0B162A', '#C83803', '#FFFFFF', '#060E1C', '#3A5070', '#E87850'],
  Dolphins:          ['#008E97', '#FC4C02', '#FFFFFF', '#006068', '#40B0B8', '#E0F4F5'],
  Vikings:           ['#4F2683', '#FFC62F', '#FFFFFF', '#341960', '#C89800', '#888888'],
  Seahawks:          ['#002244', '#69BE28', '#A5ACAF', '#FFFFFF', '#001428', '#4A8A18'],
  Eagles:            ['#004C54', '#A5ACAF', '#000000', '#FFFFFF', '#003038', '#3A3A3A'],
  Saints:            ['#D3BC8D', '#101820', '#FFFFFF', '#A88C5C', '#E8D4A8', '#888888'],
  Ravens:            ['#241773', '#000000', '#9E7C0C', '#FFFFFF', '#180F50', '#C8A030'],

  // ── Music Genres ──────────────────────────────────────────
  'Jazz Club':       ['#3D1A24', '#8B6914', '#C4A87A', '#E8D4A0', '#6A6060', '#1A0808'],
  'Delta Blues':     ['#1A1A3E', '#2E3B7A', '#7A6090', '#8B7060', '#B8A880', '#3A3050'],
  Country:           ['#3A5A7A', '#D46820', '#E8C870', '#A82818', '#8B5A38', '#F0E0C0'],
  'Hip Hop':         ['#0A0A0A', '#C0C0C0', '#CC1A00', '#D4AC20', '#0055EE', '#F0F0F0'],
  'Heavy Metal':     ['#000000', '#8B0000', '#505050', '#C0C0C0', '#E8E0D8', '#2A2A2A'],
  'Punk Rock':       ['#0A0A0A', '#FF0080', '#FFE000', '#FFFFFF', '#CC00CC', '#00CC44'],
  Classical:         ['#6B1A2A', '#F5ECD0', '#C8901A', '#1A2A6B', '#E8D8B0', '#8B6A1A'],
  EDM:               ['#000011', '#00F5FF', '#0044FF', '#AA00FF', '#FFFFFF', '#00FF88'],
  Reggae:            ['#CC1100', '#F5B800', '#008800', '#1A1A1A', '#FF6600', '#FFFFFF'],
  Soul:              ['#4A1A4A', '#8B4520', '#C06880', '#C8901A', '#F0D8C0', '#2A0A2A'],
  Folk:              ['#6B3318', '#D4901A', '#6A8A50', '#F5E8CC', '#A04020', '#4A7A9A'],
  Gospel:            ['#4A0A7A', '#FFD700', '#1A3A8A', '#AA1010', '#FFFFFF', '#E8A030'],
  'Indie Rock':      ['#2D3A4A', '#C84820', '#D4A060', '#8B7050', '#4A6A4A', '#E8D8C0'],
  'R&B':             ['#1A0A3A', '#6B1A8A', '#C84A20', '#E8B060', '#F5E8D0', '#3A1A5A'],
  Opera:             ['#4A0A0A', '#8B0A1A', '#C8A84B', '#F5F0E0', '#2A1A0A', '#6B1A2A'],
  Ambient:           ['#203060', '#405080', '#6090B8', '#80B4D8', '#B0D4E8', '#E8F4F8'],

  // ── Holidays & Festivals ──────────────────────────────────
  'Mardi Gras':        ['#702963', '#FFD700', '#00A550', '#4B0082', '#C89000', '#006633'],
  'Día de los Muertos':['#F5821F', '#E91E8C', '#7B2D8B', '#00B4AA', '#FFD700', '#1A0A2E'],
  Halloween:           ['#FF6600', '#1A1A1A', '#7B2D8B', '#FF8C00', '#2A0A2A', '#E8A030'],
  Christmas:           ['#C41E3A', '#006B3C', '#FFD700', '#FFFFFF', '#8B0000', '#A3C65B'],
  Hanukkah:            ['#003F8A', '#4B9CD3', '#C0C0C0', '#FFFFFF', '#001F50', '#8AB4D8'],
  Diwali:              ['#C8002E', '#FF8C00', '#FFD700', '#8B2FC9', '#FF1493', '#006060'],
  'Chinese New Year':  ['#CC0000', '#FFD700', '#FF8C00', '#800000', '#FFED60', '#4B0000'],
  'St. Patricks':      ['#009B4E', '#FFFFFF', '#FFD700', '#006633', '#4CAF7D', '#003322'],
  Carnival:            ['#FF2200', '#FFD700', '#00CC44', '#0055EE', '#FF0088', '#FF6600'],
  Holi:                ['#FF3355', '#FF8800', '#FFDD00', '#44CC22', '#2288FF', '#DD22FF'],
  Easter:              ['#FFB7C5', '#BFA2DB', '#B5EAD7', '#FDFD96', '#AEC6CF', '#FFD9A0'],
  Pride:               ['#FF1A1A', '#FF7700', '#FFEE00', '#00BB44', '#1144FF', '#9900CC'],
  Thanksgiving:        ['#8B3A00', '#C87830', '#E8B060', '#F5D080', '#2D5A27', '#1A1A0A'],
  'New Year':          ['#000033', '#001A6B', '#C8A84B', '#FFD700', '#FFFFFF', '#8B7730'],
  Valentines:          ['#8B0020', '#CC0033', '#FF6699', '#FF99BB', '#FFD0DC', '#FFB3C1'],
  Oktoberfest:         ['#4A2A8A', '#2A5A1A', '#C8A84B', '#C83A1A', '#F5E8C0', '#8B6914'],

  // ── Nature ────────────────────────────────────────────────
  Aurora:            ['#0D1B2A', '#1B4332', '#00A896', '#7B2D8B', '#00D4FF', '#AEFFD8'],
  'Deep Ocean':      ['#001233', '#023E8A', '#0096C7', '#00B4D8', '#48CAE4', '#90E0EF'],
  Sahara:            ['#C8903C', '#E8B86D', '#F5D5A0', '#A86828', '#D4956A', '#6B4226'],
  Rainforest:        ['#1B4332', '#40916C', '#52B788', '#F77F00', '#E9C46A', '#6B2D0A'],
  'Cherry Blossom':  ['#FFB7C5', '#FF8FAB', '#C8102E', '#355E3B', '#F8F0F5', '#FFCDD2'],
  Volcano:           ['#FF4500', '#FF8C00', '#FFD700', '#1A0A00', '#8B0000', '#4A4A4A'],
  Arctic:            ['#E8F4F8', '#B3D4E8', '#7FB3D8', '#4A90B8', '#2C6080', '#0A3050'],
  'Coral Reef':      ['#FF7B54', '#FFB26B', '#FFD56F', '#06D6A0', '#118AB2', '#073B4C'],
  Thunderstorm:      ['#0D0D1A', '#1A1A3E', '#4A4A8A', '#FFFFFF', '#FFD700', '#9999DD'],
  'Autumn Forest':   ['#8B2500', '#C24B1A', '#E87830', '#F5B941', '#6B3A1F', '#3A2010'],
  Bioluminescence:   ['#050D12', '#0A1F2E', '#00F5FF', '#00CC88', '#4400AA', '#88FFDD'],
  'Desert Bloom':    ['#C86491', '#E8847A', '#F5C27A', '#8B5E3C', '#D4A86A', '#6B3A1A'],
  'Alpine Peak':     ['#0A1A2A', '#8AAAC4', '#C0D8E8', '#FFFFFF', '#3A5A3A', '#6B3A1A'],
  Tundra:            ['#4A5560', '#7A8A88', '#A8B8B0', '#C8D0C8', '#E0E8E0', '#F0F4F2'],
  Meadow:            ['#4A7A2A', '#6A9A4A', '#8AB86A', '#D4E890', '#F5F0D0', '#FF8FAB'],
  Monsoon:           ['#0A1020', '#1A2A3A', '#2A4A6A', '#4A7AA0', '#80A8C8', '#C0D8F0'],

  // ── Historical Cultures ───────────────────────────────────
  'Ancient Egypt':   ['#C8A84B', '#2B5FA0', '#B5451B', '#1A1A1A', '#E8D080', '#F5F0E0'],
  'Ancient Rome':    ['#7B1F3A', '#C8A84B', '#F5F0E0', '#B5451B', '#3A3A3A', '#8B6914'],
  'Feudal Japan':    ['#2D3047', '#C62A2A', '#FFB5C8', '#1A1A1A', '#C8A84B', '#2D5A27'],
  Aztec:             ['#006B5E', '#C8A84B', '#C62A2A', '#4A1A7A', '#D4956A', '#2A1A0A'],
  Viking:            ['#1A3A5C', '#8B6914', '#C62A2A', '#4A4A5A', '#C0C0C0', '#2A1A0A'],
  Byzantine:         ['#C8A84B', '#8B1F4A', '#2A5A8A', '#F5F0E0', '#6B1A6B', '#C0A870'],
  'Ming Dynasty':    ['#C62A2A', '#F5F0E0', '#2B5FA0', '#C8A84B', '#1A1A1A', '#90C090'],
  'Ancient Greece':  ['#B5451B', '#1A1A1A', '#F5F0E0', '#2B5FA0', '#4A7A40', '#C8A84B'],
  Inca:              ['#C8A84B', '#6B2D8B', '#B5451B', '#2D7A2D', '#F5C050', '#1A0A00'],
  Celtic:            ['#2D5A27', '#8B6914', '#4A1A7A', '#707080', '#2A1A0A', '#C8A84B'],
  'Ottoman Empire':  ['#8B1F4A', '#C8A84B', '#2B5FA0', '#F5F0E0', '#1A1A1A', '#E87830'],
  Mesopotamia:       ['#1A3A8A', '#C8A84B', '#C87028', '#8B6050', '#F5E8CC', '#2A1A0A'],
  'Mughal India':    ['#8B0A1A', '#C8A84B', '#006B5E', '#4A0A8A', '#E8D080', '#2A1A0A'],
  Polynesian:        ['#006B8A', '#00A09A', '#F5D060', '#C84820', '#4A8A4A', '#E8C880'],
  'Silk Road':       ['#8B3A00', '#C8A84B', '#4A1A6B', '#1A4A6B', '#C84A20', '#F5E8D0'],
  'Ancient India':   ['#CC4400', '#E8A820', '#2B6B3A', '#1A2A8A', '#C8A84B', '#F5E8D0'],

  // ── Landmark Events ───────────────────────────────────────
  'Moon Landing':      ['#0A0A1A', '#888888', '#D4D0C8', '#C8A84B', '#E8E8E8', '#102040'],
  'French Revolution': ['#002395', '#FFFFFF', '#ED2939', '#C8A84B', '#1A1A1A', '#8B1A1A'],
  'Berlin Wall':       ['#888888', '#CC0000', '#0000CC', '#FFD700', '#F5F5F5', '#2A2A2A'],
  Woodstock:           ['#D4692A', '#E8C050', '#8B6914', '#2D7A2D', '#7A2D7A', '#F5E8C0'],
  'D-Day':             ['#4A5A3A', '#A8906A', '#2A5A8A', '#8B7060', '#1A1A1A', '#C0C0C0'],
  Titanic:             ['#001233', '#1A3A6B', '#C8A84B', '#F5F0E0', '#C62A2A', '#888888'],
  'Gold Rush':         ['#C8A84B', '#8B6914', '#4A3A2A', '#D4956A', '#F5E8C0', '#1A0A00'],
  'Civil Rights':      ['#C62A2A', '#C8A84B', '#1A1A8A', '#F5F0E0', '#1A1A1A', '#6B3A1A'],
  'Industrial Age':    ['#1A1A1A', '#8B3A1A', '#C87830', '#4A4A5A', '#C0C0C0', '#F5E8D0'],
  'American Revolution': ['#C62A2A', '#1A3A6B', '#F5F0E0', '#C8A84B', '#2A2A2A', '#4A6A4A'],
  'Great Fire 1666':   ['#CC3300', '#FF6600', '#FF9900', '#1A0800', '#4A2A1A', '#552200'],
  'Cold War':          ['#8B1A1A', '#C0C0C0', '#1A3A6B', '#C8A84B', '#2A2A2A', '#4A4A5A'],
  'Space Race':        ['#0A0A2A', '#1A2A6B', '#C0C0C0', '#C8A84B', '#E8E8E8', '#3A5A8A'],
  Prohibition:         ['#2A1A0A', '#8B6914', '#C4A464', '#C8A084', '#1A2A3A', '#6B3A1A'],
  Suffragette:         ['#4A1A6B', '#8B4A8B', '#FFFFFF', '#2D7A2D', '#C8C0D8', '#6B9A6B'],
  Renaissance:         ['#8B4513', '#C8A84B', '#2B5FA0', '#B5451B', '#F5F0E0', '#4A7A2A'],

  // ── Nations (flag colours) ────────────────────────────────
  // Top 10 most-populated countries + 2026 World Cup nations
  // Palette order: dominant flag colour(s) first, then shades/accents
  India:         ['#FF9933', '#138808', '#FFFFFF', '#000080', '#FF6600', '#004D1A'],
  China:         ['#DE2910', '#FFDE00', '#B01F0C', '#FFAA00', '#8A0808', '#FFE566'],
  USA:           ['#B22234', '#3C3B6E', '#FFFFFF', '#8B1520', '#1A1A5E', '#F0F0F0'],
  Indonesia:     ['#CE1126', '#FFFFFF', '#A50E1E', '#F5F5F5', '#FF2040', '#D8D8D8'],
  Pakistan:      ['#01411C', '#FFFFFF', '#007A3D', '#F5F5F5', '#004D20', '#00A048'],
  Brazil:        ['#009C3B', '#FEDF00', '#002776', '#FFFFFF', '#007A2F', '#C8A800'],
  Nigeria:       ['#008751', '#FFFFFF', '#005A38', '#F5F5F5', '#00A060', '#E0E0E0'],
  Bangladesh:    ['#006A4E', '#F42A41', '#004D39', '#D01A2E', '#00865A', '#FF4757'],
  Russia:        ['#FFFFFF', '#0039A6', '#D52B1E', '#F0F0F0', '#002B80', '#AA1A10'],
  Ethiopia:      ['#078930', '#FCDD09', '#DA121A', '#055A20', '#C8AA00', '#AA0010'],
  Argentina:     ['#74ACDF', '#FFFFFF', '#F8C843', '#4B8AC0', '#F0F0F0', '#2A6AA8'],
  France:        ['#002395', '#ED2939', '#FFFFFF', '#001A70', '#C01A2A', '#F0F0F0'],
  England:       ['#CF142B', '#FFFFFF', '#AA0018', '#F5F5F5', '#FF1A35', '#E0E0E0'],
  Germany:       ['#000000', '#DD0000', '#FFCE00', '#1A1A1A', '#AA0000', '#C8A800'],
  Spain:         ['#AA151B', '#F1BF00', '#8B0010', '#D4A000', '#CC1A22', '#5A3A00'],
  Portugal:      ['#006600', '#FF0000', '#FFD700', '#004400', '#CC0000', '#C8A800'],
  Netherlands:   ['#AE1C28', '#21468B', '#FFFFFF', '#FF6611', '#1A1A8A', '#8B0010'],
  Mexico:        ['#006847', '#CE1126', '#FFFFFF', '#004D35', '#AA0E1E', '#D4D4D4'],
  Canada:        ['#FF0000', '#FFFFFF', '#CC0000', '#F0F0F0', '#AA0000', '#E0E0E0'],
  Japan:         ['#FFFFFF', '#BC002D', '#F5F5F5', '#9A0022', '#E8E8E8', '#FF003A'],
  'South Korea': ['#FFFFFF', '#CD2E3A', '#003478', '#000000', '#F0F0F0', '#0029A6'],
  Morocco:       ['#C1272D', '#006233', '#9A0E1E', '#004D28', '#E03040', '#007A3D'],
  Senegal:       ['#00853F', '#FDEF42', '#E31B23', '#006430', '#D4CC00', '#B81020'],
  Colombia:      ['#FCD116', '#003087', '#CE1126', '#C8A800', '#001A6B', '#AA0E1E'],
  Belgium:       ['#000000', '#FAE042', '#EF3340', '#1A1A1A', '#C8C000', '#CC2030'],
  Croatia:       ['#FF0000', '#FFFFFF', '#0033A0', '#CC0000', '#F0F0F0', '#0022A0'],
  Uruguay:       ['#FFFFFF', '#5AABD7', '#F8C843', '#3A8AC0', '#F0F0F0', '#1A72B0'],
  Australia:     ['#00008B', '#CC0001', '#FFFFFF', '#000066', '#AA0001', '#F0F0F0'],
  'Saudi Arabia':['#006C35', '#FFFFFF', '#004D25', '#F5F5F5', '#00963A', '#D0D0D0'],
  Iran:          ['#239F40', '#FFFFFF', '#DA0000', '#007A28', '#F5F5F5', '#AA0000'],

  // ── Pop Culture ───────────────────────────────────────────
  'Star Wars':       ['#0A0A0A', '#FF6B00', '#C8906A', '#E8F0F8', '#CC2200', '#C8A84B'],
  'Dark Side Moon':  ['#000000', '#CC00CC', '#0055EE', '#00AA44', '#FFDD00', '#FF2200'],
  'Abbey Road':      ['#87CEEB', '#888888', '#FFFFFF', '#1A1A1A', '#C8A87A', '#F5D890'],
  'Pulp Fiction':    ['#FFE500', '#0A0A0A', '#C8906A', '#FFFFFF', '#CC2200', '#2A2A2A'],
  'The Matrix':      ['#000000', '#00FF41', '#003B00', '#001A00', '#00CC33', '#CCCCCC'],
  'Blade Runner':    ['#050508', '#FF006A', '#0080FF', '#FF6A00', '#888888', '#6600CC'],
  'Warhol Marilyn':  ['#FF69B4', '#FFD700', '#008B8B', '#FF0000', '#ADFF2F', '#FF1493'],
  Jaws:              ['#001233', '#CC0000', '#F5F0E8', '#1A5FA0', '#0A0A2A', '#5AB8E8'],
  Superman:          ['#CC0000', '#0000CC', '#FFD700', '#FFFFFF', '#880000', '#AAAAFF'],
  Batman:            ['#0A0A0A', '#FFD700', '#444444', '#2A2A2A', '#888888', '#0A0A2A'],
  Nevermind:         ['#004A6B', '#00688B', '#ADD8E6', '#FFCCB3', '#85A300', '#00B4AA'],
  'Aladdin Sane':    ['#F5F0E8', '#CC0000', '#0044FF', '#0A0A0A', '#C8A84B', '#00B4D8'],
  'Wizard of Oz':    ['#CC3300', '#006B3C', '#C8A84B', '#87CEEB', '#FF69B4', '#F5F0E0'],
  'Stranger Things': ['#0A0A1A', '#C81A1A', '#00B4FF', '#FFD700', '#2A1A4A', '#F5F0E8'],
  'Breaking Bad':    ['#1A3A1A', '#4A8A1A', '#C8C060', '#8B7840', '#2A2A2A', '#E8E0C0'],
  '2001 Odyssey':    ['#0A0A1A', '#FFFFFF', '#C8C0B8', '#CC0000', '#B0A090', '#F0F0F0'],
};

export const PALETTE_KEYS = Object.keys(PALETTES);

export const PALETTE_GROUPS = [
  {
    name: 'Brands',
    keys: ['Ade Mills', 'Google', 'Coca-Cola', "McDonald's", 'IKEA', 'Spotify', 'Netflix', 'Instagram', 'Starbucks', 'Amazon', 'Apple', 'Nike', 'Ferrari', 'Lego', 'Pepsi', 'Twitter'],
  },
  {
    name: 'Design',
    keys: ['Vibrant', 'Bold', 'Pastel', 'Earth', 'Nordic', 'Sunset', 'Forest', 'Mono', 'Candy', 'Jewel', 'Slate'],
  },
  {
    name: 'Popular',
    keys: ['Rainbow', 'Metro', 'Ocean', 'Cosmic', 'Cafe', 'Garden', 'Tropical', 'Midnight', 'Harvest', 'Navy', 'Dusk', 'Cherry', 'Glacier'],
  },
  {
    name: 'Art & Decades',
    keys: ['Synthwave', 'Vaporwave', 'Neon 80s', 'Miami 80s', 'Grunge 90s', 'Pop 90s', 'Groovy 70s', 'Disco', 'Art Deco', 'Bauhaus', 'Pop Art', 'Postmodern', 'Minimalist', 'Brutalist', 'Urban', 'Memphis', 'Cyberpunk', 'Lo-Fi', 'Kodachrome', 'Cassette', 'Art Nouveau', 'Psychedelic', 'Mod 60s', 'Rockabilly', 'New Wave', 'Glam Rock'],
  },
  {
    name: 'NBA',
    keys: ['Hawks', 'Celtics', 'Nets', 'Hornets', 'Bulls', 'Cavaliers', 'Mavericks', 'Nuggets', 'Pistons', 'Warriors', 'Rockets', 'Pacers', 'Clippers', 'Lakers', 'Grizzlies', 'Heat', 'Bucks', 'Wolves', 'Pelicans', 'Knicks', 'Thunder', 'Magic', '76ers', 'Suns', 'Blazers', 'Kings', 'Raptors', 'Jazz', 'Wizards', 'Spurs'],
  },
  {
    name: 'NBA Retro',
    keys: ['NJ Nets', 'Hornets Classic', 'Jazz Classic', 'Bucks Classic', 'Heat Vice', 'Nuggets Rainbow', 'SuperSonics', 'Sonics 95-01', 'Van Grizzlies', 'Raptors Classic', 'Mavs Classic', 'Pacers ABA'],
  },
  {
    name: 'NCAA',
    keys: ['Alabama', 'Ohio State', 'Georgia', 'Michigan', 'Notre Dame', 'Clemson', 'Texas', 'Penn State', 'LSU', 'Oklahoma', 'Kentucky', 'Duke', 'Kansas', 'UNC', 'UCLA', 'UConn', 'Gonzaga', 'Indiana', 'Michigan State', 'Syracuse', 'Arizona State'],
  },
  {
    name: 'NFL',
    keys: ['Cowboys', 'Packers', 'Steelers', '49ers', 'Chiefs', 'Bears', 'Dolphins', 'Vikings', 'Seahawks', 'Eagles', 'Saints', 'Ravens'],
  },
  {
    name: 'Music',
    keys: ['Jazz Club', 'Delta Blues', 'Country', 'Hip Hop', 'Heavy Metal', 'Punk Rock', 'Classical', 'EDM', 'Reggae', 'Soul', 'Folk', 'Gospel', 'Indie Rock', 'R&B', 'Opera', 'Ambient'],
  },
  {
    name: 'Holidays',
    keys: ['Mardi Gras', 'Día de los Muertos', 'Halloween', 'Christmas', 'Hanukkah', 'Diwali', 'Chinese New Year', 'St. Patricks', 'Carnival', 'Holi', 'Easter', 'Pride', 'Thanksgiving', 'New Year', 'Valentines', 'Oktoberfest'],
  },
  {
    name: 'Nature',
    keys: ['Aurora', 'Deep Ocean', 'Sahara', 'Rainforest', 'Cherry Blossom', 'Volcano', 'Arctic', 'Coral Reef', 'Thunderstorm', 'Autumn Forest', 'Bioluminescence', 'Desert Bloom', 'Alpine Peak', 'Tundra', 'Meadow', 'Monsoon'],
  },
  {
    name: 'Cultures',
    keys: ['Ancient Egypt', 'Ancient Rome', 'Feudal Japan', 'Aztec', 'Viking', 'Byzantine', 'Ming Dynasty', 'Ancient Greece', 'Inca', 'Celtic', 'Ottoman Empire', 'Mesopotamia', 'Mughal India', 'Polynesian', 'Silk Road', 'Ancient India'],
  },
  {
    name: 'Events',
    keys: ['Moon Landing', 'French Revolution', 'Berlin Wall', 'Woodstock', 'D-Day', 'Titanic', 'Gold Rush', 'Civil Rights', 'Industrial Age', 'American Revolution', 'Great Fire 1666', 'Cold War', 'Space Race', 'Prohibition', 'Suffragette', 'Renaissance'],
  },
  {
    name: 'Nations',
    keys: ['India', 'China', 'USA', 'Indonesia', 'Pakistan', 'Brazil', 'Nigeria', 'Bangladesh', 'Russia', 'Ethiopia', 'Argentina', 'France', 'England', 'Germany', 'Spain', 'Portugal', 'Netherlands', 'Mexico', 'Canada', 'Japan', 'South Korea', 'Morocco', 'Senegal', 'Colombia', 'Belgium', 'Croatia', 'Uruguay', 'Australia', 'Saudi Arabia', 'Iran'],
  },
  {
    name: 'Pop Culture',
    keys: ['Star Wars', 'Dark Side Moon', 'Abbey Road', 'Pulp Fiction', 'The Matrix', 'Blade Runner', 'Warhol Marilyn', 'Jaws', 'Superman', 'Batman', 'Nevermind', 'Aladdin Sane', 'Wizard of Oz', 'Stranger Things', 'Breaking Bad', '2001 Odyssey'],
  },
];

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r, g, b) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

const TEMP_WARM_TARGET = [255, 149, 0]; // #FF9500
const TEMP_COOL_TARGET = [0, 153, 255]; // #0099FF

// Blends each palette colour toward a warm or cool target by an amount
// proportional to |shift|. shift: -100 (cool) .. 0 (off) .. 100 (warm).
export function applyColorTemperatureShift(palette, shift) {
  if (!shift) return palette;
  const target = shift > 0 ? TEMP_WARM_TARGET : TEMP_COOL_TARGET;
  const amount = Math.min(1, Math.abs(shift) / 100) * 0.5;
  return palette.map(hex => {
    const [r, g, b] = hexToRgb(hex);
    return rgbToHex(
      r + (target[0] - r) * amount,
      g + (target[1] - g) * amount,
      b + (target[2] - b) * amount,
    );
  });
}

// Mulberry32 seeded PRNG — gives consistent colours per block across re-renders
function mulberry32(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


export const SHAPE_SEL = 'rect, circle, ellipse, path, polygon, polyline';

export function findLayer(root, name) {
  for (const g of root.querySelectorAll('g')) {
    const id    = (g.getAttribute('id') || '').toLowerCase();
    const label = (g.getAttribute('inkscape:label') || g.getAttribute('label') || '').toLowerCase();
    if (id.includes(name) || label.includes(name)) return g;
  }
  return null;
}

// The artwork's colour slots, in the order colour modes number them: each
// { els, group: 'bg' | 'shape' | 'all', indexInGroup }. Built-in shapes have
// one element per slot (background layer first, then the shape layer, else
// document order). Imported shapes (utils/svgImport.js) tag elements with
// data-slot="n" instead, so every element of one colour shares a slot;
// untagged elements keep their own colour.
export function slotGroups(root) {
  const bgLayer = findLayer(root, 'background') || findLayer(root, 'bg');
  const shapeLayer = findLayer(root, 'shape');
  const tagged = [...root.querySelectorAll(SHAPE_SEL)].filter(el => el.hasAttribute('data-slot'));
  if (tagged.length) {
    const byKey = new Map();
    for (const el of tagged) {
      const k = +el.getAttribute('data-slot');
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(el);
    }
    const counts = { bg: 0, shape: 0, all: 0 };
    return [...byKey.keys()].sort((a, b) => a - b).map(k => {
      const els = byKey.get(k);
      const group = bgLayer?.contains(els[0]) ? 'bg' : (bgLayer || shapeLayer) ? 'shape' : 'all';
      return { els, group, indexInGroup: counts[group]++ };
    });
  }
  if (bgLayer || shapeLayer) {
    return [
      ...[...(bgLayer?.querySelectorAll(SHAPE_SEL) ?? [])].map((el, i) => ({ els: [el], group: 'bg', indexInGroup: i })),
      ...[...(shapeLayer?.querySelectorAll(SHAPE_SEL) ?? [])].map((el, i) => ({ els: [el], group: 'shape', indexInGroup: i })),
    ];
  }
  return [...root.querySelectorAll(SHAPE_SEL)].map((el, i) => ({ els: [el], group: 'all', indexInGroup: i }));
}

// Build a map of CSS class name → fill colour from <style> blocks in the SVG.
// Needed because many SVG exporters (Illustrator, etc.) use class-based fills
// rather than direct fill attributes.
export function buildClassFillMap(root) {
  const map = {};
  root.querySelectorAll('style').forEach(styleEl => {
    const text = styleEl.textContent || '';
    for (const [, cls, fill] of text.matchAll(/\.([^{,\s]+)[^{]*\{[^}]*\bfill\s*:\s*([^;}\s]+)/gs)) {
      const f = fill.trim();
      if (f !== 'none' && f !== 'transparent') map[cls] = f;
    }
  });
  return map;
}

// The effective fill an element has in the source markup (attribute, inline
// style or class), lower-cased; null when it has none.
function readFill(el, classFillMap) {
  const norm = (v) => {
    const s = v.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    return s;
  };
  const fill = el.getAttribute('fill');
  if (fill && fill !== 'none' && fill !== 'transparent') return norm(fill);
  const m = (el.getAttribute('style') || '').match(/\bfill\s*:\s*([^;'"]+)/);
  if (m && m[1].trim() !== 'none' && m[1].trim() !== 'transparent') return norm(m[1]);
  const cls = (el.getAttribute('class') || '').trim().split(/\s+/).find(c => classFillMap?.[c]);
  return cls ? norm(classFillMap[cls]) : null;
}

function applyFill(el, color, classFillMap) {
  const fill  = el.getAttribute('fill');
  const style = el.getAttribute('style') || '';

  if (fill && fill !== 'none' && fill !== 'transparent') {
    // Direct presentation attribute
    el.setAttribute('fill', color);
    return;
  }

  if (/\bfill\s*:/.test(style)) {
    // Inline style fill
    el.setAttribute('style', style.replace(
      /\bfill\s*:\s*([^;'"]+)/g,
      (_, v) => (v.trim() !== 'none' && v.trim() !== 'transparent') ? `fill:${color}` : `fill:${v}`
    ));
    return;
  }

  // Class-based fill — add inline style to override (inline > class specificity)
  const cls = el.getAttribute('class') || '';
  if (cls && classFillMap) {
    const hasFillClass = cls.trim().split(/\s+/).some(c => classFillMap[c]);
    if (hasFillClass) {
      el.setAttribute('style', `${style}${style ? ';' : ''}fill:${color}`);
    }
  }
}

// Gradient mode: colour each block by its normalised canvas position.
// gridCol/gridRow/gridCols/gridRows are passed as extra args when mode === 'gradient'.
// ── Colour-template cache ─────────────────────────────────────────────────────
// colorizeSvg runs once per visible block per relevant state change — for grids
// with hundreds of blocks, that's hundreds of DOMParser/XMLSerializer round
// trips on every palette swap, gradient tweak, or offset nudge. But
// block.svgContent is a static per-asset string (every block of a given asset
// shares the same reference), and the *set* of fillable elements plus how each
// one expresses its fill (attribute / inline style / class override) depends
// only on that static markup — never on mode, palette, seed, or position.
//
// So: parse + stamp placeholder fills + serialize exactly once per unique
// svgContent, split the result into static string segments around the
// placeholders, and cache it. Every later call becomes pure colour arithmetic
// plus string concatenation — no DOM involved at all.
const _colorTemplateCache = new Map(); // svgContent → template | null

function buildColorTemplate(svgContent) {
  if (_colorTemplateCache.has(svgContent)) return _colorTemplateCache.get(svgContent);

  let template = null;
  try {
    const doc = new DOMParser().parseFromString(svgContent, 'image/svg+xml');
    if (!doc.querySelector('parsererror')) {
      const root = doc.documentElement;
      const classFillMap = buildClassFillMap(root);
      const hasLayers  = !!(findLayer(root, 'background') || findLayer(root, 'bg') || findLayer(root, 'shape'));

      // Slot order must match the sequence colorizeSvg originally assigned
      // colours in (bg layer first, then shape layer, else document order) —
      // each mode's colour math depends on a slot's position in that sequence.
      const slots = slotGroups(root);

      // The colour each slot has in the source artwork — what 'none' colour
      // mode shows, and the base that per-slot pins override.
      const originalColours = slots.map(slot => readFill(slot.els[0], classFillMap));

      // Stamp each fillable element with its slot's placeholder through the
      // same applyFill() codepath used at runtime, so it lands in whichever
      // mechanism (attribute / inline style / class override) the real colour
      // would use — then split the serialized markup around those placeholders.
      slots.forEach((slot, i) => slot.els.forEach(el => applyFill(el, `__FILL_${i}__`, classFillMap)));
      const marked = new XMLSerializer().serializeToString(doc);

      const parts = [];
      let last = 0;
      for (const m of marked.matchAll(/__FILL_(\d+)__/g)) {
        parts.push(marked.slice(last, m.index));
        parts.push(+m[1]);
        last = m.index + m[0].length;
      }
      parts.push(marked.slice(last));

      template = {
        parts,
        slotMeta: slots.map(({ group, indexInGroup }) => ({ group, indexInGroup })),
        hasLayers,
        originalColours,
        // Slots that actually carry a fill in the markup (applyFill skips
        // fill:none / unfilled elements, so those never get a placeholder).
        paintable: [...new Set(parts.filter(p => typeof p === 'number'))],
      };
    }
  } catch {
    template = null;
  }

  _colorTemplateCache.set(svgContent, template);
  return template;
}

// Gradient colour mode: how far along the gradient (0..1) a position is,
// with nx, ny across the grid (0..1). Shared with Linework's line groups.
export function gradientT(nx, ny, settings, seed = 0) {
  const {
    angle = 45, gradMode = 'linear', centerX = 0.5, centerY = 0.5,
    gradScale = 1, jitter = 0, repeat = 1, repeatMode = 'tile',
  } = settings;
  let t;
  if (gradMode === 'radial') {
    const maxDist = Math.max(
      Math.hypot(0 - centerX, 0 - centerY),
      Math.hypot(1 - centerX, 0 - centerY),
      Math.hypot(0 - centerX, 1 - centerY),
      Math.hypot(1 - centerX, 1 - centerY),
    );
    t = maxDist > 0 ? Math.min(Math.hypot(nx - centerX, ny - centerY) / maxDist, 1) : 0;
  } else {
    const rad = (angle * Math.PI) / 180;
    const cx = Math.cos(rad);
    const cy = Math.sin(rad);
    const raw = nx * cx + ny * cy;
    const rawMin = Math.min(0, cx) + Math.min(0, cy);
    const rawMax = Math.max(0, cx) + Math.max(0, cy);
    t = rawMax > rawMin ? (raw - rawMin) / (rawMax - rawMin) : 0;
  }

  t = t * gradScale;

  if (repeat > 1) {
    t = t * repeat;
    if (repeatMode === 'mirror') {
      const raw = t % 2;
      t = raw <= 1 ? raw : 2 - raw;
    } else {
      t = t % 1;
    }
  }

  if (jitter > 0) {
    const jitterRand = ((seed * 2654435761) >>> 0) / 4294967296;
    t += (jitterRand - 0.5) * jitter;
  }

  return Math.min(1, Math.max(0, t));
}

// Mesh colour mode: the inverse-distance blend of the mesh points at nx, ny.
export function meshColourAt(points, nx, ny, weightPower = 2) {
  let r = 0, g = 0, b = 0, wsum = 0;
  for (const p of points) {
    const dist = Math.hypot(nx - p.x, ny - p.y);
    if (dist < 1e-6) return p.hex;
    const w = 1 / Math.pow(dist, weightPower);
    const [pr, pg, pb] = hexToRgb(p.hex);
    r += pr * w; g += pg * w; b += pb * w; wsum += w;
  }
  return rgbToHex(r / wsum, g / wsum, b / wsum);
}

// Pure re-derivation of colorizeSvg's per-mode colour assignment as a flat
// colours[] array indexed by slot id — or null if this mode/state combination
// applies no fill changes (caller falls back to the original markup).
// mix: each palette colour's share in Random (utils/mix.js), or null for even.
function computeSlotColours(template, mode, palette, seed, colorOffset, bgOptions, gradientPos, meshPos, mix = null) {
  const { slotMeta, hasLayers } = template;
  if (!slotMeta.length) return [];

  if (mode === 'random') {
    const rand = mulberry32(seed);
    return slotMeta.map(() => palette[mix ? pickShare(mix, rand()) : Math.floor(rand() * palette.length)]);
  }

  if (mode === 'uniform') {
    const rand    = mulberry32(seed);
    const bgPool  = bgOptions.length ? bgOptions : [palette[0]];
    const bgColor = bgPool[Math.floor(rand() * bgPool.length)];
    return slotMeta.map(({ group, indexInGroup }) => {
      if (hasLayers) return group === 'bg' ? bgColor : palette[(indexInGroup + 1 + colorOffset) % palette.length];
      return palette[(indexInGroup + colorOffset) % palette.length];
    });
  }

  if (mode === 'gradient' && gradientPos) {
    const { gridCol, gridRow, gridCols, gridRows, gradMode = 'linear', gradBgColors, reverseBg = false } = gradientPos;
    const radial = gradMode === 'radial';
    const nx = gridCols > 1 ? gridCol / (gridCols - 1) : (radial ? 0.5 : 0);
    const ny = gridRows > 1 ? gridRow / (gridRows - 1) : (radial ? 0.5 : 0);
    const t = gradientT(nx, ny, gradientPos, seed);
    const blockColor = palette[Math.round(t * (palette.length - 1))];
    const bgPool = gradBgColors && gradBgColors.length ? gradBgColors : [palette[0]];
    const rand = mulberry32(seed);
    const bgColorForGrad = reverseBg
      ? palette[Math.round((1 - t) * (palette.length - 1))]
      : bgPool[Math.floor(rand() * bgPool.length)];

    return slotMeta.map(({ group }) => (hasLayers && group === 'bg') ? bgColorForGrad : blockColor);
  }

  if (mode === 'mesh' && meshPos && meshPos.points?.length) {
    const { gridCol, gridRow, gridCols, gridRows, points, weightPower = 2, bgPoints } = meshPos;
    const nx = gridCols > 1 ? gridCol / (gridCols - 1) : 0.5;
    const ny = gridRows > 1 ? gridRow / (gridRows - 1) : 0.5;
    const blend = (pts) => meshColourAt(pts, nx, ny, weightPower);

    const blockColor = blend(points);
    const rand = mulberry32(seed);
    const bgPool = bgOptions.length ? bgOptions : [palette[0]];
    const bgColorForMesh = (bgPoints && bgPoints.length) ? blend(bgPoints) : bgPool[Math.floor(rand() * bgPool.length)];

    return slotMeta.map(({ group }) => (hasLayers && group === 'bg') ? bgColorForMesh : blockColor);
  }

  return null;
}

// Per-slot colours for a block in the given mode, with `pins` ({ slotIndex:
// hex }) overriding individual slots. Falls back to the artwork's own colours
// where the mode doesn't recolour. Returns null if the SVG can't be parsed.
export function resolveSlotColours(svgContent, mode, palette, seed = 0, colorOffset = 0, bgOptions = [], gradientPos = null, meshPos = null, pins = null, mix = null) {
  const template = buildColorTemplate(svgContent);
  if (!template) return null;
  const computed = mode === 'none' || mode === 'image'
    ? null
    : computeSlotColours(template, mode, palette, seed, colorOffset, bgOptions, gradientPos, meshPos, mix);
  const colours = computed ? [...computed] : [...template.originalColours];
  if (pins) for (const [slot, hex] of Object.entries(pins)) if (hex) colours[+slot] = hex;
  return colours;
}

// Paintable slot indices and original colours for an SVG (see buildColorTemplate).
export function getColourTemplate(svgContent) {
  return buildColorTemplate(svgContent);
}

export function colorizeSvg(svgContent, mode, palette, seed = 0, colorOffset = 0, bgOptions = [], gradientPos = null, meshPos = null, pins = null, mix = null) {
  const hasPins = pins && Object.keys(pins).length > 0;
  if (mode === 'none' && !hasPins) return svgContent;

  const template = buildColorTemplate(svgContent);
  if (!template) return svgContent;

  let colours = mode === 'none' ? null : computeSlotColours(template, mode, palette, seed, colorOffset, bgOptions, gradientPos, meshPos, mix);
  if (!colours && !hasPins) return svgContent;
  if (hasPins) {
    colours = colours ? [...colours] : [...template.originalColours];
    for (const [slot, hex] of Object.entries(pins)) if (hex) colours[+slot] = hex;
  }

  const { parts } = template;
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    out += typeof parts[i] === 'number' ? colours[parts[i]] : parts[i];
  }
  return out;
}

// ── Colour aggregation ───────────────────────────────────────────────────────
// After per-shape colour assignment, merge colours whose RGB Euclidean distance
// is within `tolerance`. Most-frequent colours win (become cluster centres).
export function buildColourRemap(colours, tolerance) {
  if (tolerance <= 0) return null;
  const counts = {};
  for (const c of colours) counts[c] = (counts[c] || 0) + 1;
  const unique = Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a])
    .map(hex => ({
      hex,
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    }));
  const remap = {};
  const assigned = new Set();
  for (const pivot of unique) {
    if (assigned.has(pivot.hex)) continue;
    remap[pivot.hex] = pivot.hex;
    assigned.add(pivot.hex);
    for (const other of unique) {
      if (assigned.has(other.hex)) continue;
      const d = Math.sqrt((pivot.r - other.r) ** 2 + (pivot.g - other.g) ** 2 + (pivot.b - other.b) ** 2);
      if (d <= tolerance) { remap[other.hex] = pivot.hex; assigned.add(other.hex); }
    }
  }
  return remap;
}

// ── Image colour mode ────────────────────────────────────────────────────────
// Each shape element is coloured by sampling the source image at the shape's
// absolute canvas position, accounting for nested SVG transforms.

// Parse an SVG transform string to a 2D affine matrix [a,b,c,d,e,f]
// where (x,y) → (ax+cy+e, bx+dy+f)
export function parseTransformMatrix(str) {
  const identity = [1, 0, 0, 1, 0, 0];
  if (!str) return identity;
  const mul = (m1, m2) => [
    m1[0]*m2[0] + m1[2]*m2[1], m1[1]*m2[0] + m1[3]*m2[1],
    m1[0]*m2[2] + m1[2]*m2[3], m1[1]*m2[2] + m1[3]*m2[3],
    m1[0]*m2[4] + m1[2]*m2[5] + m1[4],
    m1[1]*m2[4] + m1[3]*m2[5] + m1[5],
  ];
  let cur = [...identity];
  for (const [, type, raw] of str.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = raw.trim().split(/[\s,]+/).map(Number);
    let m;
    if (type === 'translate') {
      m = [1,0,0,1, a[0]||0, a[1]||0];
    } else if (type === 'scale') {
      const sx = a[0]||1, sy = a[1] !== undefined ? a[1] : sx;
      m = [sx,0,0,sy,0,0];
    } else if (type === 'rotate') {
      const r = (a[0]||0)*Math.PI/180, cx = a[1]||0, cy = a[2]||0;
      const c = Math.cos(r), s = Math.sin(r);
      m = [c, s, -s, c, cx - c*cx + s*cy, cy - s*cx - c*cy];
    } else if (type === 'matrix') {
      m = [a[0]||1, a[1]||0, a[2]||0, a[3]||1, a[4]||0, a[5]||0];
    } else {
      continue;
    }
    cur = mul(cur, m);
  }
  return cur;
}

export function concatMat(parent, child) {
  return [
    parent[0]*child[0] + parent[2]*child[1], parent[1]*child[0] + parent[3]*child[1],
    parent[0]*child[2] + parent[2]*child[3], parent[1]*child[2] + parent[3]*child[3],
    parent[0]*child[4] + parent[2]*child[5] + parent[4],
    parent[1]*child[4] + parent[3]*child[5] + parent[5],
  ];
}

export function applyMat(m, x, y) {
  return [m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]];
}

// Extract representative (x,y) sample points from a shape element in its local SVG space.
export function getShapePoints(el) {
  const tag = (el.tagName || '').toLowerCase().split(':').pop();
  const f = attr => parseFloat(el.getAttribute(attr)) || 0;
  if (tag === 'rect') {
    const cx = f('x') + f('width')/2, cy = f('y') + f('height')/2;
    return [[cx, cy]];
  }
  if (tag === 'circle' || tag === 'ellipse') return [[f('cx'), f('cy')]];
  if (tag === 'line') return [[(f('x1')+f('x2'))/2, (f('y1')+f('y2'))/2]];
  if (tag === 'polygon' || tag === 'polyline') {
    const nums = (el.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number).filter(v=>!isNaN(v));
    const pts = [];
    for (let i = 0; i < nums.length-1; i += 2) pts.push([nums[i], nums[i+1]]);
    if (!pts.length) return [];
    const step = Math.max(1, Math.floor(pts.length/4));
    return pts.filter((_,i) => i % step === 0).slice(0,4);
  }
  if (tag === 'path') {
    const d = el.getAttribute('d') || '';
    const pts = [];
    // Collect absolute moveto coordinates as anchor points
    for (const [, x, y] of d.matchAll(/M\s*([\d.eE+-]+)[,\s]+([\d.eE+-]+)/g)) {
      pts.push([parseFloat(x), parseFloat(y)]);
      if (pts.length >= 5) break;
    }
    if (pts.length) return pts;
    // Fallback: first few number pairs from path data
    const nums = (d.match(/[\d.]+/g)||[]).map(Number).filter(v=>!isNaN(v));
    const fb = [];
    for (let i = 0; i < Math.min(nums.length-1, 8); i += 2) fb.push([nums[i], nums[i+1]]);
    return fb.slice(0,3);
  }
  return [];
}

// Colourize every shape element in the SVG by sampling the image at its canvas position.
// bx/by/bw/bh are the block's bounds in canvas pixel space.
// imgData = { data: Uint8ClampedArray, width, height } — full image pixel buffer.
export function colorizeSvgByImage(svgContent, bx, by, bw, bh, imgData) {
  if (!imgData) return svgContent;
  let doc;
  try {
    doc = new DOMParser().parseFromString(svgContent, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return svgContent;
  } catch { return svgContent; }

  const root = doc.documentElement;
  const classFillMap = buildClassFillMap(root);

  // Compute the viewBox → canvas block transform (replicates preserveAspectRatio="xMidYMid meet")
  let vbX = 0, vbY = 0, vbW, vbH;
  const vbStr = root.getAttribute('viewBox');
  if (vbStr) {
    const p = vbStr.trim().split(/[\s,]+/).map(Number);
    [vbX, vbY, vbW, vbH] = p;
  } else {
    vbW = parseFloat(root.getAttribute('width')) || bw;
    vbH = parseFloat(root.getAttribute('height')) || bh;
  }
  const blockScale = Math.min(bw / vbW, bh / vbH);
  const baseX = bx + (bw - vbW * blockScale) / 2 - vbX * blockScale;
  const baseY = by + (bh - vbH * blockScale) / 2 - vbY * blockScale;

  const sx = imgData.scaleX ?? 1;
  const sy = imgData.scaleY ?? 1;
  const samplePixel = (canvasX, canvasY) => {
    const px = Math.max(0, Math.min(Math.round(canvasX * sx), imgData.width  - 1));
    const py = Math.max(0, Math.min(Math.round(canvasY * sy), imgData.height - 1));
    const i = (py * imgData.width + px) * 4;
    const d = imgData.data;
    return `#${d[i].toString(16).padStart(2,'0')}${d[i+1].toString(16).padStart(2,'0')}${d[i+2].toString(16).padStart(2,'0')}`;
  };

  const SHAPE_TAGS = new Set(['rect','circle','ellipse','path','polygon','polyline','line']);

  const walk = (node, parentMat) => {
    if (node.nodeType !== 1) return;
    const localMat = parseTransformMatrix(node.getAttribute?.('transform') || '');
    const mat = concatMat(parentMat, localMat);

    const tag = (node.tagName || '').toLowerCase().split(':').pop();
    if (SHAPE_TAGS.has(tag)) {
      const pts = getShapePoints(node);
      if (pts.length) {
        let r = 0, g = 0, b = 0;
        for (const [sx, sy] of pts) {
          const [ax, ay] = applyMat(mat, sx, sy);
          const hex = samplePixel(baseX + ax * blockScale, baseY + ay * blockScale);
          r += parseInt(hex.slice(1,3), 16);
          g += parseInt(hex.slice(3,5), 16);
          b += parseInt(hex.slice(5,7), 16);
        }
        const n = pts.length;
        const color = `#${Math.round(r/n).toString(16).padStart(2,'0')}${Math.round(g/n).toString(16).padStart(2,'0')}${Math.round(b/n).toString(16).padStart(2,'0')}`;
        applyFill(node, color, classFillMap);
      }
    }

    if (node.children) {
      for (const child of node.children) walk(child, mat);
    }
  };

  walk(root, [1, 0, 0, 1, 0, 0]);

  try { return new XMLSerializer().serializeToString(doc); }
  catch { return svgContent; }
}

// ── Two-level template cache helpers ────────────────────────────────────────
// buildSvgTemplate: parse the SVG once, walk the tree, replace each shape's
// fill with a __SLOT_N__ marker while pre-computing the accumulated transforms.
// Returns a template object that is completely image-independent.
function buildSvgTemplate(svgContent) {
  let doc;
  try {
    doc = new DOMParser().parseFromString(svgContent, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return null;
  } catch { return null; }

  const root = doc.documentElement;
  const classFillMap = buildClassFillMap(root);

  let vbX = 0, vbY = 0, vbW = 0, vbH = 0;
  const vbStr = root.getAttribute('viewBox');
  if (vbStr) {
    const p = vbStr.trim().split(/[\s,]+/).map(Number);
    [vbX, vbY, vbW, vbH] = p;
  } else {
    vbW = parseFloat(root.getAttribute('width')) || 0;
    vbH = parseFloat(root.getAttribute('height')) || 0;
  }

  const shapes = [];
  const SHAPE_TAGS_SET = new Set(['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line']);

  const walk = (node, parentMat) => {
    if (node.nodeType !== 1) return;
    const localMat = parseTransformMatrix(node.getAttribute?.('transform') || '');
    const mat = concatMat(parentMat, localMat);
    const tag = (node.tagName || '').toLowerCase().split(':').pop();
    if (SHAPE_TAGS_SET.has(tag)) {
      const localPts = getShapePoints(node);
      if (localPts.length) {
        const pts = localPts.map(([x, y]) => applyMat(mat, x, y));
        const slotIdx = shapes.length;
        shapes.push({ pts });
        applyFill(node, `__SLOT_${slotIdx}__`, classFillMap);
      }
    }
    if (node.children) {
      for (const child of node.children) walk(child, mat);
    }
  };

  walk(root, [1, 0, 0, 1, 0, 0]);

  let template;
  try {
    template = new XMLSerializer().serializeToString(doc);
  } catch { return null; }

  template = template.replace(/^<\?xml[^>]*\?>\s*/i, '').replace(/<!DOCTYPE[^>]*>\s*/gi, '');
  return { vbX, vbY, vbW, vbH, shapes, template };
}

// Public: returns the image-independent template for an SVG string, or null on failure.
export function getSvgTemplate(svgContent) {
  return buildSvgTemplate(svgContent);
}

// Colorize a pre-built template by sampling the image buffer.
// No DOMParser or XMLSerializer — just pixel sampling + string replace.
export function colorizeSvgFromTemplate(tmpl, bx, by, bw, bh, imgData) {
  if (!imgData || !tmpl) return null;
  const { vbX, vbY, shapes, template } = tmpl;
  const vbW = tmpl.vbW || bw;
  const vbH = tmpl.vbH || bh;
  const blockScale = Math.min(bw / vbW, bh / vbH);
  const baseX = bx + (bw - vbW * blockScale) / 2 - vbX * blockScale;
  const baseY = by + (bh - vbH * blockScale) / 2 - vbY * blockScale;

  const sx = imgData.scaleX ?? 1;
  const sy = imgData.scaleY ?? 1;
  const samplePixel = (canvasX, canvasY) => {
    const px = Math.max(0, Math.min(Math.round(canvasX * sx), imgData.width - 1));
    const py = Math.max(0, Math.min(Math.round(canvasY * sy), imgData.height - 1));
    const i = (py * imgData.width + px) * 4;
    const d = imgData.data;
    return `#${d[i].toString(16).padStart(2, '0')}${d[i + 1].toString(16).padStart(2, '0')}${d[i + 2].toString(16).padStart(2, '0')}`;
  };

  const colors = shapes.map(({ pts }) => {
    if (!pts.length) return 'currentColor';
    let r = 0, g = 0, b = 0;
    for (const [ax, ay] of pts) {
      const hex = samplePixel(baseX + ax * blockScale, baseY + ay * blockScale);
      r += parseInt(hex.slice(1, 3), 16);
      g += parseInt(hex.slice(3, 5), 16);
      b += parseInt(hex.slice(5, 7), 16);
    }
    const n = pts.length;
    return `#${Math.round(r / n).toString(16).padStart(2, '0')}${Math.round(g / n).toString(16).padStart(2, '0')}${Math.round(b / n).toString(16).padStart(2, '0')}`;
  });

  return template.replace(/__SLOT_(\d+)__/g, (_, i) => colors[+i] ?? 'currentColor');
}
