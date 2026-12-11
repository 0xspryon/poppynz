# UAT: Admin → Onboarding

The page lists every family and helper: where they are in getting started, the dates
they reached each milestone, how long onboarding takes, and a way to reach out.

Do this on **staging**, signed in as an admin. You need one test family and one test helper
whose email inbox you can open. A `+` address on your own inbox works, e.g. `kay+fam1@poppynz.com`.

## 1. The list

- [ ] **Admin → Onboarding** is in the menu, just under Users.
- [ ] Your test family and helper are listed, newest sign-up first, with name, email, phone and a
      Family/Helper badge.
- [ ] The stage line matches what they see on their own Getting started card. For example, a
      family that hasn't listed needs shows "Next: Needs · 1 of 5 done".
- [ ] The coloured bars show each step: green = done, yellow = with us, magenta = theirs to do,
      grey = locked. Hovering a bar names the step.
- [ ] **Families / Helpers** tabs, the **stage** dropdown and the **search** box all narrow the list.

## 2. Dates and lead time

- [ ] "Signed up" shows the sign-up date and how many days ago it was.
- [ ] Submit the test family's application. After a reload, "Submitted" has today's date.
- [ ] Approve it. "Approved" has today's date and "(after N days)".
- [ ] The **Lead time** cards at the top (Families, Helpers) show the median days for
      sign-up → submitted, submitted → approved, sign-up → approved and approved → first care, and
      "(N people)" for how many people each number is based on.
- [ ] The line under each card counts people at each milestone:
      "Signed up 12 → Submitted 5 → Approved 3 → First care 1".
- [ ] **Signed up in the last 30 days** recalculates the numbers using only recent sign-ups. Use it to
      see whether lead time is going down.

## 3. Send a reminder

- [ ] Pick the test helper with a step still to do and click **Send reminder**. The dialog names
      their next step and email.
- [ ] Confirm. A "Reminder sent" message appears, and the getting-started email arrives in their
      inbox in their language, with a working button to that step.
- [ ] Their row now says "Last contact today (1)". Clicking it shows "Reminder email from this page"
      with your name and the time.
- [ ] "N automatic reminders" did **not** go up. A manual send doesn't use one of the 3 automatic ones.
- [ ] In the email, click **Unsubscribe**, then reload the page. The row shows **Unsubscribed** and
      **Send reminder** is greyed out.
- [ ] Someone who is "Waiting on us" or "All done" can't be sent a reminder either.

## 4. Log a contact

- [ ] Click **Log contact** on anyone. Choose "Phone call" and write a note, e.g. "Left a voicemail".
      Save.
- [ ] "Contact saved." appears, and the row's last-contact count goes up.
- [ ] The history shows the phone call, your note, your name and the time.

## 5. French

- [ ] Switch the admin app to French. The page, buttons and messages are all in French.

## What to note if something is off

The person's email, what you clicked, what you expected and what happened. A screenshot helps.
