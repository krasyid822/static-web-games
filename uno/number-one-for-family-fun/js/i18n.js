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
    'mode.botTitle': 'Lawan Komputer',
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
    'sp.varPartnersT4': 'Turnamen Berpasangan (4 Pemain • 12 Ronde)',
    'sp.varPartnersT8': 'Turnamen Berpasangan (8 Pemain • 2 Meja • 28 Ronde)',
    'sp.varChallenge': 'UNO Tantangan (Gugur)',
    'sp.challengeLimit': 'Batas Poin Gugur',
    'sp.partnerSelect': 'Pasangan Tim Anda',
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
    'sp.continueAfterOut': '<strong>Lanjut Sampai 1 Tersisa</strong> (Jangan langsung tutup ronde saat ada pemain habis kartu)',
    'sp.startBtn': 'Mulai Pertandingan',

    // Multiplayer Lobby
    'mp.title': 'Main Bareng Teman — Ruang Bermain',
    'mp.leave': 'Keluar',
    'mp.name': 'Nama Tampilan Anda',
    'mp.connMode': 'Cara Terhubung',
    'mp.createRoom': 'Buat Ruang',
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
    'mp.micAgree': '<strong>Sepakati Mode Mikrofon "UNO!"</strong> (Wajib jika semua pemain setuju)',
    'mp.needPlayersForVar': 'Variasi ini membutuhkan tepat {n} pemain.',
    'mp.hostDisconnected': 'Koneksi ke Tuan Rumah terputus. Masukkan kode ruang untuk bergabung kembali.',
    'mp.networkDisconnected': 'Koneksi internet Anda terputus. Periksa jaringan lalu masukkan kode ruang untuk bergabung kembali.',
    'mp.roomExpired': 'Kode ruang kadaluwarsa, memperbarui...',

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
    'game.varPartnersT4': 'Turnamen 4P (Fase {phase}/3)',
    'game.varPartnersT8': 'Turnamen 8P • Meja 1 (Fase {phase}/7)',
    'game.disconnectedBot': 'OFFLINE • BOT',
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
    'settings.visualVector': 'Gambar Vektor',
    'settings.visualScanned': 'Foto Kartu Asli',
    'settings.muted': 'Bisukan Efek Suara',
    'settings.volume': 'Volume Efek Suara',

    // Rules Dialog
    'rules.title': 'Aturan Resmi UNO',
    'rules.tabBasics': 'Dasar & Poin',
    'rules.tabActions': 'Kartu Aksi & +4',
    'rules.tabGuides': 'Kartu Panduan',
    'rules.basicsHtml': `
      <h4>Paket Kartu UNO (108 Kartu)</h4>
      <p>Satu kotak UNO Edisi <em>"Number 1 for Family Fun!"</em> berisi dua paket kartu dengan total 108 kartu. <strong>Paket Sampul Merah (54 kartu)</strong> terdiri atas warna <strong>Merah</strong> dan <strong>Biru</strong>, masing-masing memiliki 1 kartu angka 0, 2 kartu untuk setiap angka 1–9, 2 kartu Lewati (Skip), 2 kartu Putar Balik (Reverse), dan 2 kartu Ambil 2 (Draw 2), ditambah 2 kartu Bebas Warna (Wild) serta 2 kartu Bebas Warna +4 (Wild Draw 4).</p>
      <p><strong>Paket Sampul Biru (54 kartu)</strong> memiliki komposisi yang sama persis untuk warna <strong>Kuning</strong> dan <strong>Hijau</strong>, lengkap dengan 2 kartu Bebas Warna dan 2 kartu Bebas Warna +4. Pemain dapat menggunakan kedua paket sekaligus (108 kartu, 4 warna) atau memilih salah satu paket saja (54 kartu, 2 warna); jika bermain dengan 1 paket, pilihan warna pada kartu Bebas Warna dibatasi hanya pada 2 warna yang tersedia di paket tersebut.</p>
      <h4>Persiapan &amp; Jalannya Permainan</h4>
      <p>Sebelum bermain, setiap pemain mengambil 1 kartu untuk menentukan Pembagi Kartu; pemain dengan nilai poin tertinggi menjadi Pembagi dan berhak membagikan 7 kartu awal kepada setiap pemain (jumlah kartu awal dapat dikustomisasi). Pemain di sebelah kiri Pembagi memulai giliran pertama dengan mencocokkan kartu teratas di Tumpukan Buang berdasarkan warna, angka, atau jenis aksinya.</p>
      <p>Pemain boleh melakukan <strong>Reneging</strong>, yaitu tetap mengambil 1 kartu dari Tumpukan Ambil meskipun memiliki kartu yang cocok di tangan; setelah mengambil, pemain hanya diperbolehkan memainkan kartu yang baru diambil tersebut atau langsung melewati giliran. Sebelum memainkan kartu kedua terakhirnya, pemain wajib mengucapkan atau menekan tombol <strong>"UNO"</strong>. Jika lupa dan tertangkap oleh pemain lain sebelum giliran berikutnya dimulai, pemain tersebut harus mengambil 2 kartu hukuman.</p>
      <h4>Penghitungan Poin &amp; Kemenangan</h4>
      <p>Pemain pertama yang berhasil menghabiskan seluruh kartunya memenangkan ronde dan memperoleh poin dari seluruh kartu yang masih tersisa di tangan lawan. Kartu Angka bernilai sesuai angkanya (0–9 poin), Kartu Aksi (Ambil 2, Lewati, Putar Balik) bernilai 20 poin, sedangkan Kartu Bebas Warna dan Bebas Warna +4 bernilai 50 poin. Pemain pertama yang mencapai 500 poin memenangkan permainan, atau pada mode Alternatif, pemain dengan poin terendah saat ada yang mencapai 500 poin dinyatakan sebagai pemenang.</p>
      <h4>Pintasan Keyboard (Hotkey)</h4>
      <p>Tekan tombol <kbd>U</kbd> di keyboard untuk meneriakkan <strong>"UNO!"</strong> dengan cepat saat tombol UNO aktif di layar permainan (tidak aktif saat dialog terbuka atau sedang mengetik di kolom input).</p>
    `,
    'rules.actionsHtml': `
      <h4>Kartu Aksi</h4>
      <p><strong>Ambil 2 (+2):</strong> Saat dimainkan, pemain berikutnya harus mengambil 2 kartu dari Tumpukan Ambil dan kehilangan gilirannya. Kartu ini hanya dapat dimainkan di atas kartu berwarna sama atau di atas kartu Ambil 2 lainnya.</p>
      <p><strong>Lewati (Skip):</strong> Pemain berikutnya dalam urutan giliran langsung dilewati dan kehilangan gilirannya pada putaran tersebut. Kartu ini hanya dapat dimainkan di atas kartu berwarna sama atau di atas kartu Lewati lainnya.</p>
      <p><strong>Putar Balik (Reverse):</strong> Membalik arah putaran permainan dari searah jarum jam menjadi berlawanan arah, atau sebaliknya. Khusus pada permainan <strong>2 Pemain</strong>, kartu Putar Balik berfungsi seperti kartu Lewati sehingga Anda dapat langsung bermain lagi.</p>
      <h4>Kartu Bebas Warna &amp; Tantangan +4</h4>
      <p><strong>Bebas Warna (Wild):</strong> Memungkinkan Anda mengganti warna aktif permainan ke warna apa pun yang tersedia (terbatas pada 2 warna apabila bermain menggunakan 1 paket kartu), dan boleh dimainkan kapan saja meskipun Anda masih memiliki kartu lain yang cocok.</p>
      <p><strong>Bebas Warna +4 (Wild Draw 4):</strong> Memungkinkan Anda menentukan warna aktif berikutnya sekaligus memaksa pemain selanjutnya mengambil 4 kartu dan kehilangan gilirannya. Kartu ini hanya sah dimainkan apabila Anda <strong>tidak</strong> memiliki kartu lain di tangan yang warnanya cocok dengan warna aktif saat ini. Pemain berikutnya berhak <strong>Menantang</strong>: jika Anda terbukti bersalah, Anda yang harus mengambil 4 kartu tersebut; namun jika Anda tidak bersalah, penantang harus mengambil 4 kartu ditambah 2 kartu hukuman (total 6 kartu).</p>
    `,

    // About Dialog
    'about.title': 'Tentang Permainan',
    'about.body': '<strong>UNO Edisi Digital — "Nomor 1 untuk Keseruan Keluarga!"</strong><br />Permainan web statis yang dibangun dengan HTML, CSS, dan JavaScript. Dilengkapi aturan resmi 2 paket (108 kartu), lawan Bot cerdas, efek suara, deteksi suara "UNO!" lewat mikrofon, serta mode main bareng teman langsung dari peramban.',

    // Color Picker & Wild 4 Challenge
    'color.title': 'Pilih Warna Bebas',
    'wild4.title': 'Kartu Bebas Warna +4 Dimainkan!',
    'wild4.desc': '{name} memainkan Bebas Warna +4 dan memilih warna {color}. Apakah Anda ingin menantangnya bahwa ia sebenarnya memiliki kartu warna {prevColor}?',
    'wild4.accept': 'Terima (+4 Kartu)',
    'wild4.challenge': 'Tantang!',
    'wild4.revealTitle': 'Hasil Tantangan +4',
    'wild4.revealGuilty': 'Tantangan BERHASIL! {name} terbukti memiliki kartu berwarna {prevColor} dan harus mengambil 4 kartu.',
    'wild4.revealInnocent': 'Tantangan GAGAL! {name} tidak memiliki kartu berwarna {prevColor}. Anda harus mengambil 6 kartu.',
    'wild4.revealHandLabel': 'Kartu di tangan {name} saat memainkan +4 (warna sebelumnya: {prevColor}):',
    'wild4.continue': 'Lanjutkan',
    'overlay.skip': '⊘ LEWATI',
    'overlay.reverse': '⇄ BALIK ARAH',
    'overlay.wild': '★ BEBAS WARNA',
    'overlay.cw': '↻ Searah Jarum Jam',
    'overlay.ccw': '↺ Berlawanan Arah',
    'overlay.guilty': '⚖️ BERSALAH!',
    'overlay.challengedBy': '{challenger} menantang {offender} — Terbukti bersalah!',
    'overlay.innocent': '✓ LOLOS!',
    'overlay.challengeFailedBy': 'Tantangan {challenger} gagal!',
    'overlay.caughtUno': '🚨 TERTANGKAP!',
    'overlay.caughtUnoSub': '{catcher} menangkap {target} yang lupa teriak UNO!',
    'overlay.finishedRank': '🏆 FINIS #{rank}!',
    'log.playerFinished': '{name} menghabiskan kartu dan finis di posisi #{rank}!',

    // Round Summary
    'summary.matchOver': 'Pertandingan Selesai!',
    'summary.roundOver': 'Ronde {n} Selesai',
    'summary.winner': 'Pemenang: {name}!',
    'summary.eliminated': 'Gugur: {names}',
    'summary.pointsAwarded': '{name} memperoleh +{pts} poin.',
    'summary.backToMenu': 'Kembali ke Menu',
    'summary.nextRound': 'Ronde Berikutnya',
    'summary.table2Result': 'Meja 2: {winner} ({team}) menang +{pts} poin',
    'summary.tournamentStandings': 'Klasemen Turnamen',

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
    'sp.varPartnersT4': 'Partners Tournament (4 Players • 12 Rounds)',
    'sp.varPartnersT8': 'Partners Tournament (8 Players • 2 Tables • 28 Rounds)',
    'sp.varChallenge': 'Challenge UNO (Elimination)',
    'sp.challengeLimit': 'Elimination Point Limit',
    'sp.partnerSelect': 'Your Team Partner',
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
    'sp.continueAfterOut': '<strong>Continue Until 1 Left</strong> (Do not end the round immediately when a player runs out of cards)',
    'sp.startBtn': 'Start Match',

    // Multiplayer Lobby
    'mp.title': 'Play with Friends — P2P Lobby',
    'mp.leave': 'Leave',
    'mp.name': 'Your Display Name',
    'mp.connMode': 'Connection Mode',
    'mp.createRoom': 'Create Room',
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
    'mp.micAgree': '<strong>Agree on Microphone "UNO!" Mode</strong> (Required if all players agree)',
    'mp.needPlayersForVar': 'This variation requires exactly {n} players.',
    'mp.hostDisconnected': 'Connection to Host was lost. Enter the room code to reconnect.',
    'mp.networkDisconnected': 'Your internet connection was lost. Check your network and enter the room code to reconnect.',
    'mp.roomExpired': 'Room code expired, refreshing...',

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
    'game.varPartnersT4': '4P Tournament (Phase {phase}/3)',
    'game.varPartnersT8': '8P Tournament • Table 1 (Phase {phase}/7)',
    'game.disconnectedBot': 'OFFLINE • BOT',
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
    'settings.visualVector': 'Vector SVG',
    'settings.visualScanned': 'Scanned Real Cards',
    'settings.muted': 'Mute Sound Effects',
    'settings.volume': 'SFX Volume',

    // Rules Dialog
    'rules.title': 'Official UNO Rules',
    'rules.tabBasics': 'Basics & Scoring',
    'rules.tabActions': 'Action & Wild 4',
    'rules.tabGuides': 'Guide Cards',
    'rules.basicsHtml': `
      <h4>UNO Card Packs (108 Cards)</h4>
      <p>One box of UNO <em>"Number 1 for Family Fun!"</em> contains two card packs totaling 108 cards. The <strong>Red Pack (54 cards)</strong> features <strong>Red</strong> and <strong>Blue</strong> cards, each containing one 0 card, two of each number 1–9, two Skip cards, two Reverse cards, and two Draw 2 cards, plus two Wild cards and two Wild Draw 4 cards.</p>
      <p>The <strong>Blue Pack (54 cards)</strong> has the exact same composition for <strong>Yellow</strong> and <strong>Green</strong> cards, along with two Wild cards and two Wild Draw 4 cards. Players can play with both packs together (108 cards, 4 colors) or choose a single pack (54 cards, 2 colors); when playing with 1 pack, Wild color choices are limited to the 2 colors available in that pack.</p>
      <h4>Setup &amp; Gameplay</h4>
      <p>Before the round begins, each player draws 1 card to determine the Dealer; the player with the highest point value becomes the Dealer and deals 7 cards to each player (customizable). The player to the left of the Dealer plays first by matching the top card of the Discard pile by color, number, or action.</p>
      <p>Players may always <strong>Renege</strong> by drawing 1 card from the Draw pile on their turn even if they hold a playable card; after drawing, you may only play the newly drawn card or pass your turn. Before playing your second-to-last card, you must say or press <strong>"UNO"</strong>. If you forget and another player catches you before the next player starts their turn, you must draw 2 penalty cards.</p>
      <h4>Scoring &amp; Winning</h4>
      <p>The first player to empty their hand wins the round and scores points for all cards remaining in opponents' hands. Number cards are worth face value (0–9 points), Action cards (Draw 2, Skip, Reverse) are worth 20 points, and Wild / Wild Draw 4 cards are worth 50 points. The first player to reach 500 points wins the match, or in Alternative Scoring, the player with the lowest points when someone reaches 500 wins.</p>
      <h4>Keyboard Shortcuts (Hotkeys)</h4>
      <p>Press the <kbd>U</kbd> key to quickly call <strong>"UNO!"</strong> whenever the UNO button is active on the game screen (disabled while a dialog is open or typing in an input field).</p>
    `,
    'rules.actionsHtml': `
      <h4>Action Cards</h4>
      <p><strong>Draw 2 (+2):</strong> When played, the next player must draw 2 cards from the Draw pile and forfeit their turn. It may only be played on a matching color or on another Draw 2 card.</p>
      <p><strong>Skip:</strong> The next player in turn order is skipped and loses their turn. It may only be played on a matching color or on another Skip card.</p>
      <p><strong>Reverse:</strong> Reverses the direction of play. In <strong>2-Player</strong> games, Reverse acts like a Skip card, allowing you to immediately play another card.</p>
      <h4>Wild Cards &amp; +4 Challenge</h4>
      <p><strong>Wild:</strong> Allows you to change the active color to any available color (restricted to 2 colors when playing with 1 pack), and may be played even if you hold another playable card.</p>
      <p><strong>Wild Draw 4 (+4):</strong> Allows you to choose the next active color while forcing the next player to draw 4 cards and lose their turn. It is only legal to play when you have <strong>no</strong> card in hand matching the current active color. The next player may <strong>Challenge</strong>: if you are guilty, you must draw the 4 cards instead; if you are innocent, the challenger must draw 4 cards plus 2 penalty cards (6 cards total).</p>
    `,

    // About Dialog
    'about.title': 'About',
    'about.body': '<strong>UNO Digital Edition — "Number 1 for Family Fun!"</strong><br />Static web game built with HTML, CSS, and ES Modules. Features 2-pack 108-card rules, Bot AI, Web Audio API SFX, Microphone "UNO!" detection, and serverless WebRTC P2P multiplayer.',

    // Color Picker & Wild 4 Challenge
    'color.title': 'Choose Wild Color',
    'wild4.title': 'Wild Draw 4 Played!',
    'wild4.desc': '{name} played Wild Draw 4 and chose {color}. Do you want to challenge that they actually have a {prevColor} card?',
    'wild4.accept': 'Accept (+4 Cards)',
    'wild4.challenge': 'Challenge!',
    'wild4.revealTitle': 'Wild Draw 4 Challenge Result',
    'wild4.revealGuilty': 'Challenge SUCCEEDED! {name} held a {prevColor} card and must draw 4 cards.',
    'wild4.revealInnocent': 'Challenge FAILED! {name} had no {prevColor} cards. You must draw 6 cards.',
    'wild4.revealHandLabel': "{name}'s hand when playing +4 (previous color: {prevColor}):",
    'wild4.continue': 'Continue',
    'overlay.skip': '⊘ SKIP',
    'overlay.reverse': '⇄ REVERSE',
    'overlay.wild': '★ WILD',
    'overlay.cw': '↻ Clockwise',
    'overlay.ccw': '↺ Counter-Clockwise',
    'overlay.guilty': '⚖️ GUILTY!',
    'overlay.challengedBy': '{challenger} challenged {offender} — Caught guilty!',
    'overlay.innocent': '✓ INNOCENT!',
    'overlay.challengeFailedBy': "{challenger}'s challenge failed!",
    'overlay.caughtUno': '🚨 CAUGHT!',
    'overlay.caughtUnoSub': '{catcher} caught {target} forgetting to call UNO!',
    'overlay.finishedRank': '🏆 FINISHED #{rank}!',
    'log.playerFinished': '{name} ran out of cards and finished #{rank}!',

    // Round Summary
    'summary.matchOver': 'Match Over!',
    'summary.roundOver': 'Round {n} Over',
    'summary.winner': 'Winner: {name}!',
    'summary.eliminated': 'Eliminated: {names}',
    'summary.pointsAwarded': '{name} awarded +{pts} pts.',
    'summary.backToMenu': 'Back to Menu',
    'summary.nextRound': 'Next Round',
    'summary.table2Result': 'Table 2: {winner} ({team}) won +{pts} pts',
    'summary.tournamentStandings': 'Tournament Standings',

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
