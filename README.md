# Prayer Times and Qibla Dashboard

Daily prayer times for any city, a live countdown to the next prayer, and a Qibla compass.

**Live demo:** https://shahbazlakhani.github.io/Prayer-Times-and-Qibla/

![Screenshot](screenshots/preview.png)

## Features
- Finds your location automatically (or type any city), picks the calculation method for your country, supports Hanafi, Shafi, Ahl-e-Hadith and Shia timings, works worldwide
- Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha for any city, or by your location
- Countdown to the next prayer in the city's own time zone
- Hijri and Gregorian date
- Calculation methods (Karachi, Qatar, Umm Al-Qura, MWL, ISNA, Egyptian) and Hanafi or Shafi Asr
- 12-hour and 24-hour clock
- Menu with Home (times, Qibla, upcoming events) and My Dashboard (personal tracking)
- Upcoming Islamic events (Ramadan, Eid al-Fitr, Eid al-Adha, Ashura and more) with day countdown and moon sighting adjustment
- Prayer tracker: tick each prayer daily, see a 7-day view and streak, download the log as .csv or .txt
- Tracking dashboard: today, streak, 30-day completion, best streak, a 30-day heatmap and per-prayer bars
- Mark any past day too, and get a monthly report (totals, streak, most missed prayer) you can print or save as PDF
- "Support us" button that opens WhatsApp (edit `support.js` with your number)
- One-tap prayer ticks right in the prayer list, a short Home with folded extras, crescent app icon, and a first-run welcome guide
- Seasonal cards that appear and disappear by the Hijri date (Ramadan, Eid, Ashura, Ayyam-e-Beez, first days of Dhul Hijjah, Friday), and a Ramadan tab with a Sehri/Iftar timetable and planner
- Daily ayah (alquran.cloud API), dua and tasbeeh that fills the counter
- "Did you pray?" card, Quran reading tracker, and a calendar file (.ics) with prayer alarms
- Prayer alerts (chime and notification while the app is open), Ramadan mode (Sehri and Iftar countdown), Qaza counter, fasting tracker, backup and restore
- Installable as a mobile app (PWA) that opens full screen and works offline with the last loaded times
- Responsive layout for phones, tablets and desktop
- Qibla bearing calculated from the Kaaba coordinates, with a live phone compass

## Content accuracy
All religious text is in `content.js`. Quran text is fetched from the alquran.cloud API by reference and is never typed by hand. A hadith or dua is added only after it has been checked against a source (for example sunnah.com), and the source is shown next to it. Cards have a "Report an error" link.

## Tech
HTML, CSS and vanilla JavaScript. Times come from the free [Aladhan API](https://aladhan.com/prayer-times-api). No API key and no backend.

## Run locally
Open `index.html` in a browser. Use HTTPS (for example GitHub Pages) for the phone compass and location features.

## Notes
Times can differ by a few minutes between calculation methods. Confirm with your local mosque.
