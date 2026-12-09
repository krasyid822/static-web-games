/**
 * UNO Digital Edition — Internationalization (i18n)
 * Default: Bahasa Indonesia (sesuai KBBI & bahasa sehari-hari yang mudah dipahami)
 */

const LANG_STORAGE_KEY = 'uno_lang';

const COLOR_MAP = {
  id: {
    red: 'Merah',
    blue: 'Biru',
    yellow: 'Kuning',
    green: 'Hijau',
  },
  en: {
    red: 'Red',
    blue: 'Blue',
    yellow: 'Yellow',
    green: 'Green',
  },
};

const DICT = {
  id: {
    // Landing
    'landing.badge': 'Edisi Digital • 2 Paket (108 Kartu)',
    'landing.subtitle': 'Nomor 1 untuk Keseruan Keluarga! Main luring melawan Bot cerdas atau ajak teman bermain langsung.',
    'landing.start': 'Mulai Bermain',
    'landing.rules': 'Aturan Main',
    'landing.settings': 'Pengaturan',
    'landing.about': 'Tentang',

    // Common
    'common.back': 'Kembali',
    'common.close': 'Tutup',
    'common.continue': 'Lanjutkan',
    'common.you': 'Anda',
    'common.player': 'Pemain',
    'common.pts': 'poin',
    'common.cards': 'kartu',
    'common.card': 'Kartu',

    // Mode Selection
    'mode.title': 'Pilih Mode Permainan',
    'mode.botTitle': 'Lawan Komputer (Bot)',
    'mode.botDesc': 'Main sendiri tanpa internet. Atur 2–10 pemain, tingkat kesulitan Bot, variasi permainan, dan paket kartu.',
    'mode.botBtn': 'Atur Permainan Luring',
    'mode.mpTitle': 'Main Bareng Teman',
    'mode.mpDesc': 'Main bersama teman lewat kode ruang langsung dari peramban, lengkap dengan kotak UNO 3D dan pemungutan suara jumlah kartu.',
    'mode.mpBtn': 'Buka Ruang Bermain',

    // Single-Player Setup
    'sp.title': 'Lawan Bot — Pengaturan',
    'sp.name': 'Nama Anda',
    'sp.players': 'Jumlah Pemain (2–10)',
    'sp.difficulty': 'Tingkat Kesulitan Bot',
    'sp.diffEasy': 'Mudah (Santai)',
    'sp.diffNormal': 'Sedang (Seimbang)',
    'sp.diffHard': 'Sulit (Taktis)',
    'sp.variation': 'Variasi Permainan',
    'sp.varStandard': 'UNO Standar',
    'sp.varPartners': 'Berpasangan (4 Pemain)',
    'sp.varChallenge': 'UNO Tantangan (Gugur)',
    'sp.scoring': 'Cara Hitung Poin',
    'sp.scoreStandard': 'Standar (Pertama 500 Poin Menang)',
    'sp.scoreAlt': 'Alternatif (Poin Terendah saat 500 Menang)',
    'sp.packs': 'Paket Kartu',
    'sp.packsBoth': 'Kedua Paket (108 Kartu • 4 Warna)',
    'sp.packsRed': 'Paket Merah Saja (54 Kartu • Merah & Biru)',
    'sp.packsBlue': 'Paket Biru Saja (54 Kartu • Kuning & Hijau)',
    'sp.cards': 'Kartu Awal (Baku: 7)',
    'sp.minDraw': 'Sisa Minimal Tumpukan Ambil',
    'sp.micMode': '<strong>Mode Mikrofon "UNO!"</strong> (Ucapkan "UNO" alih-alih tekan tombol)',
    'sp.startBtn': 'Mulai Pertandingan',

    // Multiplayer Lobby
    'mp.title': 'Main Bareng Teman — Ruang Bermain',
    'mp.leave': 'Keluar',
    'mp.name': 'Nama Tampilan Anda',
    'mp.connMode': 'Cara Terhubung',
    'mp.createRoom': 'Buat Ruang (Tuan Rumah)',
    'mp.joinRoom': 'Gabung Ruang',
    'mp.btTitle': 'Bluetooth Web (Eksperimental)',
    'mp.hostHint': 'Bagikan Kode Undangan ini ke teman Anda, lalu tempel Kode Balasan dari teman di bawah:',
    'mp.genOffer': 'Buat Kode Undangan',
    'mp.copyOffer': 'Salin Kode',
    'mp.offerPlaceholder': 'Kode undangan akan muncul di sini...',
    'mp.answerInPlaceholder': 'Tempel kode balasan dari teman di sini...',
    'mp.connectPeer': 'Hubungkan Teman',
    'mp.offerInPlaceholder': 'Tempel kode undangan dari Tuan Rumah di sini...',
    'mp.createAnswer': 'Gabung & Buat Kode Balasan',
    'mp.answerOutPlaceholder': 'Kirim kode balasan ini kembali ke Tuan Rumah...',
    'mp.boxTitle': 'Klik untuk membuka Kotak UNO (Khusus Tuan Rumah)',
    'mp.packChoice': 'Pilihan Paket Tuan Rumah:',
    'mp.packsBoth': 'Kedua Paket (108)',
    'mp.packsRed': 'Paket Merah (54)',
    'mp.packsBlue': 'Paket Biru (54)',
    'mp.voteCards': 'Pilih Jumlah Kartu Awal:',
    'mp.voteBtn': 'Pilih',
    'mp.waiting': 'Menunggu pemain lain bergabung...',
    'mp.startBtn': 'Mulai Main Bersama',
    'mp.peerConnected': '• {name} ({peerId}) bergabung!',
    'mp.peerDisconnected': '• {peerId} terputus (digantikan Bot sementara).',
    'mp.needTwoPlayers': 'Minimal harus ada 2 pemain yang terhubung untuk memulai.',
    'mp.btUnsupported': 'Bluetooth Web belum didukung penuh di peramban ini atau tidak dapat bertindak sebagai Tuan Rumah. Gunakan Kode Undangan untuk bermain langsung.',
    'mp.shareLink': 'Bagikan Link',
    'mp.linkCopied': 'Link disalin!',
    'mp.codeCopied': 'Kode disalin!',
    'mp.scanQr': 'Scan QR',
    'mp.copyAnswer': 'Salin Balasan',
    'mp.offerQrHint': 'Teman cukup scan QR ini dengan kamera HP untuk langsung bergabung.',
    'mp.answerQrHint': 'Tunjukkan QR ini ke Tuan Rumah atau salin kode di bawah.',
    'mp.qrTitle': 'Scan Kode QR',
    'mp.qrScanning': 'Arahkan kamera ke kode QR...',
    'mp.qrUnsupported': 'Pemindai QR kamera tidak didukung di browser ini. Silakan tempel kode atau buka link undangan.',
    'mp.qrCameraError': 'Gagal mengakses kamera. Pastikan izin kamera diberikan.',
    'mp.offerLoadedFromLink': 'Kode undangan terisi otomatis dari link! Klik "Gabung & Buat Kode Balasan".',
    'mp.voteResult': 'Hasil Voting: {cards} kartu ({votes} suara)',

    // Dealer Selection
    'dealer.title': 'Penentuan Pembagi Kartu',
    'dealer.subtitle': 'Pemain dengan nilai kartu tertinggi menjadi pembagi',
    'dealer.tie': 'Seri antara {names}! Tekan Lanjutkan untuk mengambil ulang.',
    'dealer.winner': '{name} menjadi Pembagi Kartu!',

    // Game Table HUD
    'game.round': 'Ronde {n}',
    'game.varStandard': 'Standar',
    'game.var2p': 'Aturan Khusus 2 Pemain',
    'game.varPartners': 'Berpasangan',
    'game.varChallenge': 'Tantangan ({limit})',
    'game.micStatus': 'Mikrofon: {status}',
    'game.micOff': 'Mikrofon: Mati',
    'game.rules': 'Aturan',
    'game.quit': 'Keluar',
    'game.drawTitle': 'Ambil 1 kartu (boleh dilakukan kapan saja saat giliran Anda)',
    'game.drawPile': 'TUMPUKAN AMBIL ({n})',
    'game.drawPileLabel': 'TUMPUKAN AMBIL',
    'game.discardPile': 'TUMPUKAN BUANG',
    'game.dirCW': '↻ Searah Jarum Jam',
    'game.dirCCW': '↺ Berlawanan Arah',
    'game.yourTurn': 'GILIRAN ANDA',
    'game.otherTurn': 'Giliran {name}',
    'game.scoreLabel': ' • Skor: ',
    'game.passTurn': 'Lewati Giliran',
    'game.unoBtn': 'UNO!',
    'game.catchBtn': 'Tangkap!',
    'game.seatMeta': '{cards} kartu • {score} poin',

    // Settings
    'settings.title': 'Pengaturan',
    'settings.lang': 'Bahasa / Language',
    'settings.visual': 'Tampilan Kartu',
    'settings.visualVector': 'Mode Bawaan (Gambar Vektor)',
    'settings.visualScanned': 'Mode Khusus (Foto Kartu Asli)',
    'settings.muted': 'Bisukan Efek Suara',
    'settings.volume': 'Volume Efek Suara',

    // Rules Dialog
    'rules.title': 'Aturan Resmi UNO',
    'rules.tabBasics': 'Dasar & Poin',
    'rules.tabActions': 'Kartu Aksi & +4',
    'rules.tabGuides': 'Kartu Panduan',
    'rules.basicsHtml': `
      <ul>
        <li><strong>Tumpukan Kartu:</strong> 108 kartu dalam 2 paket (Paket Merah: Merah &amp; Biru; Paket Biru: Kuning &amp; Hijau).</li>
        <li><strong>Persiapan:</strong> Kartu tertinggi saat undian menjadi Pembagi; setiap pemain mendapat 7 kartu (dapat diubah).</li>
        <li><strong>Mencocokkan Kartu:</strong> Cocokkan kartu teratas di Tumpukan Buang berdasarkan Warna, Angka, atau Jenis Aksi.</li>
        <li><strong>Mengambil Kartu (Reneging):</strong> Anda boleh mengambil 1 kartu saat giliran Anda meski punya kartu yang cocok; setelah mengambil, Anda hanya boleh memainkan kartu yang baru diambil atau melewati giliran.</li>
        <li><strong>UNO &amp; Tangkap:</strong> Ucapkan/tekan "UNO" sebelum memainkan kartu kedua terakhir Anda. Jika tertangkap pemain lain sebelum giliran berikutnya dimulai, Anda harus mengambil 2 kartu hukuman.</li>
        <li><strong>Penghitungan Poin:</strong> Kartu Angka = sesuai angka (0–9), Kartu Aksi = 20 poin, Bebas Warna / Bebas Warna +4 = 50 poin. Pemain pertama yang mencapai 500 poin menang (atau poin terendah saat ada yang mencapai 500 pada mode Alternatif).</li>
      </ul>
    `,
    'rules.actionsHtml': `
      <ul>
        <li><strong>Ambil 2 (+2):</strong> Pemain berikutnya mengambil 2 kartu dan kehilangan gilirannya.</li>
        <li><strong>Lewati (Skip):</strong> Pemain berikutnya dilewati gilirannya.</li>
        <li><strong>Putar Balik (Reverse):</strong> Membalik arah permainan. Pada permainan <strong>2 Pemain</strong>, Putar Balik berfungsi seperti Lewati!</li>
        <li><strong>Bebas Warna (Wild):</strong> Pilih warna aktif berikutnya (terbatas 2 warna jika bermain dengan 1 paket).</li>
        <li><strong>Bebas Warna +4 (Wild Draw 4):</strong> Hanya sah dimainkan jika Anda TIDAK memiliki kartu dengan warna yang sedang aktif. Pemain berikutnya boleh <strong>Menantang</strong>: jika Anda bersalah, Anda mengambil 4 kartu; jika Anda tidak bersalah, penantang mengambil 6 kartu!</li>
      </ul>
    `,

    // About Dialog
    'about.title': 'Tentang Permainan',
    'about.body': '<strong>UNO Edisi Digital — "Nomor 1 untuk Keseruan Keluarga!"</strong><br />Permainan web statis yang dibangun dengan HTML, CSS, dan JavaScript. Dilengkapi aturan resmi 2 paket (108 kartu), lawan Bot cerdas, efek suara, deteksi suara "UNO!" lewat mikrofon, serta mode main bareng teman langsung dari peramban.',

    // Color Picker & Wild 4 Challenge
    'color.title': 'Pilih Warna Bebas',
    'wild4.title': 'Kartu Bebas Warna +4 Dimainkan!',
    'wild4.desc': '{name} memainkan Bebas Warna +4 dan memilih warna {color}. Apakah Anda ingin menantangnya?',
    'wild4.accept': 'Terima (+4 Kartu)',
    'wild4.challenge': 'Tantang!',

    // Round Summary
    'summary.matchOver': 'Pertandingan Selesai!',
    'summary.roundOver': 'Ronde {n} Selesai',
    'summary.winner': 'Pemenang: {name}!',
    'summary.eliminated': 'Gugur: {names}',
    'summary.pointsAwarded': '{name} memperoleh +{pts} poin.',
    'summary.backToMenu': 'Kembali ke Menu',
    'summary.nextRound': 'Ronde Berikutnya',

    // Card Labels
    'card.wild': 'Bebas Warna',
    'card.wild4': 'Bebas Warna +4',
    'card.draw2': 'Ambil 2',
    'card.skip': 'Lewati',
    'card.reverse': 'Putar Balik',

    // Validation & Engine Errors
    'err.pack1NotEnough': '1 paket (54 kartu) tidak cukup untuk {players} pemain × {cards} kartu + minimal {minDraw} kartu sisa (butuh {needed} kartu).',
    'err.pack2Exceeded': 'Total kartu yang dibutuhkan ({needed}) melebihi 2 paket (108 kartu). Kurangi kartu awal atau batas minimal tumpukan ambil.',
    'err.notYourTurn': 'Bukan giliran Anda.',
    'err.alreadyDrew': 'Anda sudah mengambil kartu pada giliran ini.',
    'err.cannotPlay': 'Kartu tidak dapat dimainkan.',
    'err.noCatchWindow': 'Tidak ada kesempatan tangkap yang aktif untuk pemain ini.',

    // Engine Logs
    'log.dealerTie': 'Undian pembagi kartu seri di {pts} poin — pemain yang seri mengambil ulang!',
    'log.dealerWon': '{name} mendapat nilai tertinggi ({pts} poin) dan menjadi Pembagi Kartu.',
    'log.roundStarted': 'Ronde {round} dimulai. Kartu awal: {card}.',
    'log.startDraw2': '{name} mengambil 2 kartu dari kartu awal Ambil 2 dan dilewati.',
    'log.startSkip': '{name} dilewati oleh kartu awal Lewati.',
    'log.startReverse': 'Kartu awal Putar Balik! Arah permainan dibalik; {name} bermain lebih dulu.',
    'log.startWild': '{name} memilih warna awal ({color}) dan bermain lebih dulu.',
    'log.pileExhausted': 'Tumpukan ambil & tumpukan buang habis — pengambilan kartu dilewati.',
    'log.reshuffled': 'Tumpukan buang dikocok ulang menjadi tumpukan ambil.',
    'log.drewCard': '{name} mengambil 1 kartu.',
    'log.passedTurn': '{name} melewati giliran setelah mengambil kartu.',
    'log.playedCard': '{name} memainkan {card}{colorSuffix}.',
    'log.finalDraw2': 'Ambil 2 Terakhir! {name} mengambil 2 kartu sebelum penghitungan poin.',
    'log.finalWild4': 'Bebas Warna +4 Terakhir! {name} mengambil 4 kartu sebelum penghitungan poin.',
    'log.skipped': '{name} dilewati!',
    'log.drew2LostTurn': '{name} mengambil 2 kartu dan kehilangan gilirannya.',
    'log.acceptedWild4': '{name} menerima Bebas Warna +4 dan mengambil 4 kartu.',
    'log.challengeSuccess': 'Tantangan BERHASIL! {offender} terbukti bersalah dan mengambil 4 kartu.',
    'log.challengeFail': 'Tantangan GAGAL! {offender} tidak bersalah — {challenger} mengambil 6 kartu.',
    'log.shoutedUno': '{name} berteriak UNO!',
    'log.caughtUno': '{catcher} MENANGKAP {target} yang lupa bilang UNO! (+2 kartu hukuman)',
  },

  en: {
    // Landing
    'landing.badge': 'Digital Edition • 2-Pack 108 Cards',
    'landing.subtitle': 'Number 1 for Family Fun! Play offline against smart Bots or challenge friends P2P over WebRTC.',
    'landing.start': 'Start Game',
    'landing.rules': 'Game Rules',
    'landing.settings': 'Settings',
    'landing.about': 'About',

    // Common
    'common.back': 'Back',
    'common.close': 'Close',
    'common.continue': 'Continue',
    'common.you': 'You',
    'common.player': 'Player',
    'common.pts': 'pts',
    'common.cards': 'cards',
    'common.card': 'Card',

    // Mode Selection
    'mode.title': 'Choose Play Mode',
    'mode.botTitle': 'Play vs Bot',
    'mode.botDesc': 'Single-player / Offline mode. Configure 2–10 players, Bot difficulty, Game Variations, and packs directly.',
    'mode.botBtn': 'Configure Offline Match',
    'mode.mpTitle': 'Play with Friends',
    'mode.mpDesc': 'Serverless P2P Multiplayer via WebRTC room codes (Host-as-Arbiter) with Interactive 3D Box Opening & Card Count Voting.',
    'mode.mpBtn': 'Open Multiplayer Lobby',

    // Single-Player Setup
    'sp.title': 'Play vs Bot — Setup',
    'sp.name': 'Your Name',
    'sp.players': 'Total Players (2–10)',
    'sp.difficulty': 'Bot Difficulty',
    'sp.diffEasy': 'Easy (Casual)',
    'sp.diffNormal': 'Normal (Balanced)',
    'sp.diffHard': 'Hard (Tactical)',
    'sp.variation': 'Game Variation',
    'sp.varStandard': 'Standard UNO',
    'sp.varPartners': 'Partners (4 Players)',
    'sp.varChallenge': 'Challenge UNO (Elimination)',
    'sp.scoring': 'Scoring Mode',
    'sp.scoreStandard': 'Standard (First to 500 Wins)',
    'sp.scoreAlt': 'Alternative (Lowest at 500 Wins)',
    'sp.packs': 'Card Packs',
    'sp.packsBoth': 'Both Packs (108 Cards • 4 Colors)',
    'sp.packsRed': 'Red Pack Only (54 Cards • Red & Blue)',
    'sp.packsBlue': 'Blue Pack Only (54 Cards • Yellow & Green)',
    'sp.cards': 'Starting Cards (Default 7)',
    'sp.minDraw': 'Min Draw Pile Reserve',
    'sp.micMode': '<strong>Microphone "UNO!" Mode</strong> (Speak "UNO" instead of button)',
    'sp.startBtn': 'Start Match',

    // Multiplayer Lobby
    'mp.title': 'Play with Friends — P2P Lobby',
    'mp.leave': 'Leave',
    'mp.name': 'Your Display Name',
    'mp.connMode': 'Connection Mode',
    'mp.createRoom': 'Create Room (Host)',
    'mp.joinRoom': 'Join Room',
    'mp.btTitle': 'Experimental Web Bluetooth',
    'mp.hostHint': 'Share this Offer Code with a friend, then paste their Answer Code below:',
    'mp.genOffer': 'Generate Invite Code',
    'mp.copyOffer': 'Copy Offer',
    'mp.offerPlaceholder': 'Offer code will appear here...',
    'mp.answerInPlaceholder': "Paste friend's Answer code here...",
    'mp.connectPeer': 'Connect Peer',
    'mp.offerInPlaceholder': "Paste Host's Offer code here...",
    'mp.createAnswer': 'Join & Generate Answer',
    'mp.answerOutPlaceholder': 'Send this Answer code back to the Host...',
    'mp.boxTitle': 'Click to open UNO Box (Host)',
    'mp.packChoice': 'Host Pack Choice:',
    'mp.packsBoth': 'Both Packs (108)',
    'mp.packsRed': 'Red Pack (54)',
    'mp.packsBlue': 'Blue Pack (54)',
    'mp.voteCards': 'Vote Starting Cards:',
    'mp.voteBtn': 'Vote',
    'mp.waiting': 'Waiting for players...',
    'mp.startBtn': 'Start Multiplayer Match',
    'mp.peerConnected': '• {name} ({peerId}) connected!',
    'mp.peerDisconnected': '• {peerId} disconnected (Bot AI taking over).',
    'mp.needTwoPlayers': 'Need at least 2 connected players to start.',
    'mp.btUnsupported': 'Web Bluetooth peripheral/advertising mode is not supported in standard browsers. Use WebRTC Offer/Answer codes for serverless P2P!',
    'mp.shareLink': 'Share Link',
    'mp.linkCopied': 'Link copied!',
    'mp.codeCopied': 'Code copied!',
    'mp.scanQr': 'Scan QR',
    'mp.copyAnswer': 'Copy Answer',
    'mp.offerQrHint': 'Friends can scan this QR with their phone camera to join directly.',
    'mp.answerQrHint': 'Show this QR to the Host or copy the code below.',
    'mp.qrTitle': 'Scan QR Code',
    'mp.qrScanning': 'Point your camera at the QR code...',
    'mp.qrUnsupported': 'Camera QR scanner is not supported in this browser. Please paste the code or open the invite link.',
    'mp.qrCameraError': 'Could not access camera. Please allow camera permission.',
    'mp.offerLoadedFromLink': 'Invite code loaded from link! Click "Join & Create Answer".',
    'mp.voteResult': 'Vote Result: {cards} cards ({votes} votes)',

    // Dealer Selection
    'dealer.title': 'Dealer Selection',
    'dealer.subtitle': 'Highest card value deals first',
    'dealer.tie': 'Tie between {names}! Click Continue to re-draw.',
    'dealer.winner': '{name} is the Dealer!',

    // Game Table HUD
    'game.round': 'Round {n}',
    'game.varStandard': 'Standard',
    'game.var2p': '2P Special Rules',
    'game.varPartners': 'Partners',
    'game.varChallenge': 'Challenge ({limit})',
    'game.micStatus': 'Mic: {status}',
    'game.micOff': 'Mic: Off',
    'game.rules': 'Rules',
    'game.quit': 'Quit',
    'game.drawTitle': 'Draw 1 card (Reneging allowed)',
    'game.drawPile': 'DRAW ({n})',
    'game.drawPileLabel': 'DRAW',
    'game.discardPile': 'DISCARD',
    'game.dirCW': '↻ Clockwise',
    'game.dirCCW': '↺ Counter-CW',
    'game.yourTurn': 'YOUR TURN',
    'game.otherTurn': "{name}'s Turn",
    'game.scoreLabel': ' • Score: ',
    'game.passTurn': 'Pass Turn',
    'game.unoBtn': 'UNO!',
    'game.catchBtn': 'Catch!',
    'game.seatMeta': '{cards} cards • {score} pts',

    // Settings
    'settings.title': 'Settings',
    'settings.lang': 'Language / Bahasa',
    'settings.visual': 'Visual & Media Assets',
    'settings.visualVector': 'Default Mode (Vector SVG)',
    'settings.visualScanned': 'Special Mode (Scanned Real Cards AVIF)',
    'settings.muted': 'Mute Sound Effects',
    'settings.volume': 'SFX Volume',

    // Rules Dialog
    'rules.title': 'Official UNO Rules',
    'rules.tabBasics': 'Basics & Scoring',
    'rules.tabActions': 'Action & Wild 4',
    'rules.tabGuides': 'Guide Cards',
    'rules.basicsHtml': `
      <ul>
        <li><strong>Deck:</strong> 108 cards across 2 packs (Red Pack: Red &amp; Blue; Blue Pack: Yellow &amp; Green).</li>
        <li><strong>Setup:</strong> Highest card drawn becomes Dealer; 7 cards dealt per player (customizable).</li>
        <li><strong>Matching:</strong> Match the top Discard card by Color, Number, or Action.</li>
        <li><strong>Reneging:</strong> You may always draw 1 card on your turn even if you have a playable card; after drawing, you may only play the drawn card or pass.</li>
        <li><strong>UNO &amp; Catch:</strong> Say "UNO" before playing your second-to-last card. If caught before the next player starts their turn, draw 2 penalty cards.</li>
        <li><strong>Scoring:</strong> Number = face value (0–9), Action = 20 pts, Wild/Wild4 = 50 pts. First to 500 wins (or lowest at 500 in Alternative Scoring).</li>
      </ul>
    `,
    'rules.actionsHtml': `
      <ul>
        <li><strong>Draw 2:</strong> Next player draws 2 cards and loses their turn.</li>
        <li><strong>Skip:</strong> Next player is skipped.</li>
        <li><strong>Reverse:</strong> Reverses play direction. In <strong>2-Player</strong> games, Reverse acts like Skip!</li>
        <li><strong>Wild:</strong> Choose the next active color (restricted to 2 colors when playing with 1 pack).</li>
        <li><strong>Wild Draw 4:</strong> Only legal if you have NO card matching the current active color. Next player may <strong>Challenge</strong>: if guilty, you draw 4; if innocent, challenger draws 6!</li>
      </ul>
    `,

    // About Dialog
    'about.title': 'About',
    'about.body': '<strong>UNO Digital Edition — "Number 1 for Family Fun!"</strong><br />Static web game built with HTML, CSS, and ES Modules. Features 2-pack 108-card rules, Bot AI, Web Audio API SFX, Microphone "UNO!" detection, and serverless WebRTC P2P multiplayer.',

    // Color Picker & Wild 4 Challenge
    'color.title': 'Choose Wild Color',
    'wild4.title': 'Wild Draw 4 Played!',
    'wild4.desc': '{name} played Wild Draw 4 and chose {color}. Do you want to challenge?',
    'wild4.accept': 'Accept (+4 Cards)',
    'wild4.challenge': 'Challenge!',

    // Round Summary
    'summary.matchOver': 'Match Over!',
    'summary.roundOver': 'Round {n} Over',
    'summary.winner': 'Winner: {name}!',
    'summary.eliminated': 'Eliminated: {names}',
    'summary.pointsAwarded': '{name} awarded +{pts} pts.',
    'summary.backToMenu': 'Back to Menu',
    'summary.nextRound': 'Next Round',

    // Card Labels
    'card.wild': 'Wild',
    'card.wild4': 'Wild Draw 4',
    'card.draw2': 'Draw 2',
    'card.skip': 'Skip',
    'card.reverse': 'Reverse',

    // Validation & Engine Errors
    'err.pack1NotEnough': '1 pack (54 cards) is not enough for {players} players × {cards} cards + {minDraw} min draw pile (needs {needed}).',
    'err.pack2Exceeded': 'Total cards needed ({needed}) exceeds 2 packs (108 cards). Reduce starting cards or min draw pile.',
    'err.notYourTurn': 'Not your turn.',
    'err.alreadyDrew': 'You already drew a card this turn.',
    'err.cannotPlay': 'Card cannot be played.',
    'err.noCatchWindow': 'No active Catch Window for this player.',

    // Engine Logs
    'log.dealerTie': 'Dealer draw tied at {pts} pts — tied players draw again!',
    'log.dealerWon': '{name} drew highest ({pts} pts) and is the Dealer.',
    'log.roundStarted': 'Round {round} started. Top card: {card}.',
    'log.startDraw2': '{name} draws 2 cards from starting Draw 2 and is skipped.',
    'log.startSkip': '{name} is skipped by starting Skip card.',
    'log.startReverse': 'Starting Reverse! Play direction reversed; {name} goes first.',
    'log.startWild': '{name} chooses starting color ({color}) and plays first.',
    'log.pileExhausted': 'Draw pile & discard pile exhausted — draw skipped.',
    'log.reshuffled': 'Discard pile reshuffled into Draw pile.',
    'log.drewCard': '{name} drew 1 card.',
    'log.passedTurn': '{name} passed after drawing.',
    'log.playedCard': '{name} played {card}{colorSuffix}.',
    'log.finalDraw2': 'Final Draw 2! {name} draws 2 cards before scoring.',
    'log.finalWild4': 'Final Wild Draw 4! {name} draws 4 cards before scoring.',
    'log.skipped': '{name} is skipped!',
    'log.drew2LostTurn': '{name} draws 2 cards and loses their turn.',
    'log.acceptedWild4': '{name} accepted Wild Draw 4 and drew 4 cards.',
    'log.challengeSuccess': 'Challenge SUCCEEDED! {offender} was guilty and drew 4 cards.',
    'log.challengeFail': 'Challenge FAILED! {offender} was innocent — {challenger} drew 6 cards.',
    'log.shoutedUno': '{name} shouted UNO!',
    'log.caughtUno': '{catcher} CAUGHT {target} not saying UNO! (+2 penalty cards)',
  },
};

let currentLang = localStorage.getItem(LANG_STORAGE_KEY) || 'en';
if (!DICT[currentLang]) currentLang = 'en';

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  if (!DICT[lang]) return;
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

export function getColorLabel(color) {
  return COLOR_MAP[currentLang]?.[color] || COLOR_MAP.en[color] || color;
}

export function t(key, params = {}) {
  const str = DICT[currentLang]?.[key] ?? DICT.en[key] ?? key;
  return str.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

export function applyTranslations(root = document) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang;

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });

  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });
}
