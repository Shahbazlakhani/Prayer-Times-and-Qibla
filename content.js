// All religious text used by the app lives in this file, so it can be reviewed and corrected
// without touching the code. RULES: Quran text is never typed here, it is fetched from the
// alquran.cloud API by reference ("surah:ayah"). A hadith or dua is added only after it has been
// checked against a source such as sunnah.com, and its source is written next to it.
// Last checked against sources: December 2026 (items marked "verified").
const CONTENT = {
  // Duas. { q: "surah:ayah" } is fetched from the Quran API. Others are typed and verified.
  duas: [
    { q: "2:201" }, { q: "20:114" }, { q: "20:25" }, { q: "7:23" }, { q: "9:129" }, { q: "3:8" },
    { // verified: sunnah.com Sunan Abi Dawud 1522, graded Sahih (Al-Albani)
      ar: "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ",
      en: "O Allah, help me to remember You, to thank You, and to worship You in the best manner.",
      src: "Sunan Abi Dawud 1522 (Sahih). Taught to be said after each prayer."
    },
    { // verified: sunnah.com Jami at-Tirmidhi 3513 (Hasan Sahih); Ibn Majah 3850 has it without "Karim"
      ar: "اللَّهُمَّ إِنَّكَ عَفُوٌّ كَرِيمٌ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
      en: "O Allah, You are Pardoning and Generous, You love to pardon, so pardon me.",
      src: "Jami at-Tirmidhi 3513 (Hasan Sahih). Taught by the Prophet to Aisha for Laylat al-Qadr."
    }
  ],
  // Tasbeeh after each obligatory prayer. verified: Sahih Muslim 596 (Ka'b ibn Ujrah)
  tasbeeh: [
    { ar: "سُبْحَانَ اللَّهِ", en: "Glory be to Allah.", n: 33, src: "After each obligatory prayer: Sahih Muslim 596. Sahih al-Bukhari 843 mentions 33 for each." },
    { ar: "الْحَمْدُ لِلَّهِ", en: "All praise is for Allah.", n: 33, src: "After each obligatory prayer: Sahih Muslim 596. Sahih al-Bukhari 843 mentions 33 for each." },
    { ar: "اللَّهُ أَكْبَرُ", en: "Allah is the Greatest.", n: 34, src: "After each obligatory prayer: Sahih Muslim 596 (34). Sahih al-Bukhari 843 mentions 33." }
  ],
  // Ayah references. The text itself comes from the API.
  ayahRefs: ["2:45", "2:152", "2:153", "2:186", "2:255", "2:286", "3:139", "3:159", "3:173", "4:103", "9:51", "11:114", "13:28", "14:7", "16:128", "17:23", "18:10", "20:14", "21:87", "25:74", "29:45", "29:69", "33:41", "39:10", "39:53", "40:60", "49:13", "51:56", "65:2", "65:3", "94:5", "94:6"],
  ayahRamadan: ["2:183", "2:185", "2:186", "97:1", "97:3"],
  ayahFriday: ["62:9"],
  // Islamic events by Hijri [name, month, day, note, custom]. custom = true means people differ
  // about the date or about observing it.
  events: [
    ["Islamic New Year", 1, 1],
    ["Day of Ashura", 1, 10],
    ["Mawlid (12 Rabi al-Awwal)", 3, 12, "Commonly observed. Scholars differ about its date and about observing it.", true],
    ["Isra and Mi'raj", 7, 27, "Commonly observed. Scholars differ about its date and about observing it.", true],
    ["Mid-Sha'ban (Shab-e-Barat)", 8, 15, "Commonly observed. Scholars differ about observing it.", true],
    ["First day of Ramadan", 9, 1],
    ["Laylat al-Qadr (27th night, traditional)", 9, 27, "Commonly sought on this night. Scholars differ on which night it is."],
    ["Eid al-Fitr", 10, 1],
    ["Day of Arafah", 12, 9],
    ["Eid al-Adha", 12, 10]
  ],
  // Cards that appear by Hijri date. Only checked statements have a source in brackets.
  seasons: {
    preRamadan: { title: "Ramadan is coming", text: "Plan your Quran reading and look at the timetable.", link: true },
    ramadan: { title: "Ramadan Mubarak", text: "Day {d} of Ramadan.", toggles: [["Fast", "I am fasting today"], ["Taraweeh", "Taraweeh"], ["Sadaqah", "Sadaqah"]], link: true },
    eidFitr: { title: "Eid Mubarak", items: [
      "Eat something, preferably dates, before you leave for the Eid prayer (Sahih al-Bukhari 953).",
      "Pay Sadaqat al-Fitr before the Eid prayer (Sunan Abi Dawud)."
    ] },
    eidAdha: { title: "Eid al-Adha Mubarak", items: [
      "Fasting is not allowed on Eid day or on the days of Tashreeq (11 to 13 Dhul Hijjah). A pilgrim who has no sacrificial animal has an exception (Sahih al-Bukhari 1997)."
    ] },
    dhulhijjah: { title: "The first days of Dhul Hijjah", text: "The Day of Arafah is the 9th. Please confirm the dates with your local moon-sighting announcement." },
    ashura: { title: "Ashura", text: "Today is the {d}th of Muharram. Many Muslims fast around Ashura. Please ask a scholar for the details.", toggles: [["Fast", "I am fasting today"]] },
    beez: { title: "Ayyam-e-Beez", text: "Today is the {d}th of the Hijri month. Many Muslims fast on the 13th, 14th and 15th. Please ask a scholar for the details.", toggles: [["Fast", "I am fasting today"]] },
    jumuah: { title: "Jumu'ah Mubarak", toggles: [["JKahf", "Read Surah Al-Kahf"], ["JDurood", "Send durood"], ["JEarly", "Go early to Jumu'ah"]] }
  }
};
