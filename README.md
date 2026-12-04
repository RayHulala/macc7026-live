# MACC7026 · Live classroom

[Student entry](https://rayhulala.github.io/macc7026-live/) · [Sample projector display](https://rayhulala.github.io/macc7026-live/?view=preview) · [Slide QR codes and placement guide](slide-qr/)

## Run a class on the instructor’s Mac

1. Double-click **Start-Classroom.command** in the local project. The Mac needs Python 3 and GitHub CLI signed in as RayHulala. The first launch obtains the Cloudflare tunnel client from its official GitHub release. The launcher opens the private instructor dashboard and publishes the current room address to GitHub Pages. Keep the Mac and launcher running through class.
2. On a phone using cellular data, scan the course QR. Give GitHub Pages a few minutes to update. The launcher also prints a direct student URL for immediate access. Select **BlackRock · opening vote**, then **Open selected round**. Students enter their names once per browser and submit. A receipt confirms submission. Each browser has a private participant token for matching before-and-after votes. Using another device or clearing storage starts a different participant record.
3. Click **Open projector page** and project that tab. Keep the dashboard on the private screen. You and Sean can use the private dashboard to filter names, reasons, choices and matched changes. To put a written answer on screen, check the excerpt after reading it for any names the student included. Close voting, then **Release results**. The projector gets a snapshot of counts and chosen excerpts. Opening a new round clears it.
4. In Game II the decision to reveal or skip the other player’s payoffs is committed before the payoff choice. Retrying a submission or refreshing holds the original choice. For the BlackRock paired vote, only participants present in both rounds enter the switch count.
5. Press Control-C in the launcher after class. Names and answers remain in the instructor Mac’s private SQLite file under `~/Library/Application Support/MACC7026/classroom/`. The GitHub repo contains course prompts, public code, QR assets and the temporary connection address. The internet connection uses a temporary Cloudflare Quick Tunnel with no uptime guarantee. Moodle receives pre-class work.

**If the internet tunnel is unavailable**, quit that launcher and open **Start-on-Class-WiFi.command**. Students and the Mac must share a trusted network that permits device-to-device connections. After following the fixed QR, students tap **Open classroom on Wi-Fi**. This fallback uses direct local HTTP. The direct address in the launcher is also available if GitHub Pages is updating. Rehearse on the actual classroom network.

**Teaching team access.** The launcher signs the Mac’s instructor browser in automatically. Sean can use the same Mac, or open the student URL with `?view=staff` and enter the staff key shared privately by Ruishen. The key lives beside the database in `staff.secret`. Use the public HTTPS route for remote staff access. The QR codes are for students.

The December 6 rehearsal at `?view=preview` uses illustrative data and works while the host is offline.

## Try a vote and the instructor dashboard

[Submit a practice JetBlue vote](https://rayhulala.github.io/macc7026-live/?view=demo-student), then [open the example instructor dashboard](https://rayhulala.github.io/macc7026-live/?view=demo-staff) in the same browser. The example uses four fictional students and saves your practice entry on this device. Close voting, select an excerpt and release results to see the projector view. **Reset example** returns all three views to their starting state.

## Rehearse the remaining sessions

Choose a date on the [projector rehearsal](https://rayhulala.github.io/macc7026-live/?view=preview). The rehearsal runs independently of the Mac and uses illustrative submissions. Each row below also has a student QR and a placement guide in the [slide packet](https://rayhulala.github.io/macc7026-live/downloads/Sessions-2-6-slide-QRs.zip).

| Session | Classroom sequence |
|---|---|
| [Dec 13](https://rayhulala.github.io/macc7026-live/?view=preview&session=dec13) | Ferrari opening and board votes, then household carbon rebates |
| [Dec 15](https://rayhulala.github.io/macc7026-live/?view=preview&session=dec15) | Maple Leaf role caucus, manager rankings, stakeholder retention ballots |
| [Jan 10](https://rayhulala.github.io/macc7026-live/?view=preview&session=jan10) | JetBlue voluntary and required disclosure, then HKEX comments and rule drafting |
| [Jan 12](https://rayhulala.github.io/macc7026-live/?view=preview&session=jan12) | Apple weighted rating, then Calyx before and after the fee-policy debate |
| [Jan 16](https://rayhulala.github.io/macc7026-live/?view=preview&session=jan16) | Apple green bond bid against the bidder’s conventional benchmark |

Use the current **MACC7026-Classroom-Mac.zip** from the course admin folder to host these rounds. The numbered Setup, Start and End commands run from Finder. One Maple Leaf manager submits each mixed group’s ranking and each of the five stakeholder roles submits one ballot. On January 16, the host can match a bid to the earlier Apple rating when the student returns through the same browser and the teaching Mac has the January 12 database. Students who change devices can enter their saved score.

## Cold calls during class

On the private dashboard, **Who to call on** shows up to two students, their ballot or bid, an excerpt when available, and a question from the teaching notes. It updates while voting is open. **Other answers** cycles through remaining students. A text match identifies a possible topic. Read the excerpt before using the question. Try the [JetBlue instructor rehearsal](https://rayhulala.github.io/macc7026-live/?view=demo-staff).

The local suggestions work on all 21 rounds. For optional model follow-ups, run **Configure-SiliconFlow.command** on the teaching Mac before starting class. Choose the region that issued the key, then enter it at the hidden macOS Keychain prompt. Setup makes one model call with fictional teaching themes and reports the measured time. Restart the classroom if it was already running. In each desired round, click **Start AI follow-ups**. **Pause AI follow-ups** stops further requests. Opening a round starts with AI paused.

The host sends the round’s teaching goal, predefined argument labels, their counts, and prepared questions to SiliconFlow. Names, typed answers, individual ballots and participant IDs stay out of model requests. One answer can match several themes. The model suggests a follow-up, and the dashboard maps its themes to names locally. A slow or unavailable provider leaves the local cards usable. The model is Qwen/Qwen3-8B with thinking disabled. For a terminal-launched host, the optional environment variables are SILICONFLOW_API_KEY and MACC_SILICONFLOW_REGION (com or cn). Finder setup uses Keychain. The local region setting lives in the MACC7026 Application Support folder.
