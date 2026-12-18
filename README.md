# Restaurant Nouran — website (مطعم نوران)

- `index.html`: the website **and** the staff area, on one page.
  - Website: hero, opening hours and contact, menu, online booking with dishes chosen in advance, gallery, map, FAQ.
  - Staff area: the **Admin** button (lock icon) at the top, or the "Staff area" link in the footer (direct address: `index.html#admin`).
    Dashboard (revenue by month and year), reservations, menu and prices, customers, settings.
    **Sign out** takes you back to the website.
- `api.php`: the booking server. It is what makes customers' bookings reach the staff area.

Default password: **Nour2026!** (change it under Settings → Change password).

---

## ⚠️ Important: how bookings reach the staff area

The site works in two modes. The staff area shows which mode is active at the top of the page:

| Shown in the staff area | When | Where bookings go |
|---|---|---|
| 🟢 **Online: bookings from all devices** | The site is on a host with **PHP** | On the server (`data/store.php`). Every booking, from any phone or computer, appears in the staff area within a few seconds. |
| 🟠 **Demo mode: this browser only** | Files opened by double-click, or a host without PHP (Netlify, GitHub Pages…) | Only in the browser where the booking was made. A customer's booking from their phone does **not** arrive. |

👉 **For real customers, the site must be on PHP hosting.**

## Going live (5 minutes)
1. Get hosting that supports PHP 7.4 or later. Almost all of them do: Hostinger, o2switch, OVH, InfinityFree (free), cPanel hosting, etc.
2. Upload the **whole folder** (all files, including `api.php` and the `data` folder) to `public_html/` (or `www/`).
3. Check that the `data` folder is **writable**: permissions 755 or 775 in the file manager.
4. Open your site and click **Admin** (or go to `https://your-domain/#admin`). The badge must say **"Online: bookings from all devices"**.
5. Change the password right away (Settings).

## Testing on your own computer with the server
- With **XAMPP**: copy the folder into `C:\xampp\htdocs\nouran`, start Apache, then open `http://localhost/nouran/`.
- Or, if PHP is installed: in the folder, run `php -S localhost:8000`, then open `http://localhost:8000/`.
To simulate a customer, open the site on your phone (same Wi-Fi, using your PC's IP address) or in another browser. The booking appears in the staff area.

## Staff area
- New bookings appear on their own (refreshed every 4 seconds), with a **New** label and a notification. The list shows the newest requests first.
- Statuses: Pending → Confirmed → Completed (or Cancelled). Revenue counts Confirmed and Completed bookings. It uses the billed amount when you enter one, otherwise the value of the pre-ordered dishes.
- Export to Excel (CSV), backup and restore.

## Before going live
- Opening hours, time slots and capacity: `assets/js/data.js` (`INFO`) **and** at the top of `api.php` (`SLOTS`, `CAPACITY_PER_SLOT`).
- Prices: in the staff area → Menu & prices. The sample prices are estimates.
- Photos: replace `assets/photos/` with the high-resolution originals.

## Security
Passwords are hashed (`password_hash`), sessions expire after 12 hours, and dish prices are recalculated on the server. The data file cannot be downloaded (protected with `.htaccess` + a PHP guard).
