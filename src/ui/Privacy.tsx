import { Logo } from './Logo'

/** Keep this true: update it whenever codiee starts to store or share something new. */
export function Privacy() {
  return (
    <main className="policy clay">
      <a href="/" className="policy-home" aria-label="codiee">
        <Logo />
      </a>
      <h1>Privacy policy</h1>
      <p>Last updated 11 December 2026</p>

      <h2>What codiee stores</h2>
      <ul>
        <li>Your name, email address and profile photo, which Google shares when you sign in.</li>
        <li>The files and folders you create, and the code in them.</li>
        <li>Where you stopped: your open file, open folders and cursor positions.</li>
        <li>Your phone number, only if you choose to add it.</li>
      </ul>

      <h2>Why</h2>
      <p>
        To sign you in, save your work, and let you carry on where you stopped. If you add a phone
        number, it is used only to contact you about codiee.
      </p>

      <h2>Who can see it</h2>
      <p>
        Other people who use codiee cannot see your data. The person who runs codiee can see it in
        the database. codiee does not sell your data, show ads, or use tracking tools.
      </p>
      <p>
        codiee uses Google Firebase to sign you in and store your data, and Vercel to host the site.
        They process data for codiee, and may record technical details such as your IP address.
      </p>

      <h2>Your code</h2>
      <p>
        Your code runs in your own browser. It is saved to your account, but codiee does not run it
        on a server.
      </p>

      <h2>On your device</h2>
      <p>
        codiee keeps your sign-in, a copy of your files for working offline, and your panel sizes in
        your browser. Clear this site's data in your browser to remove them.
      </p>

      <h2>How long it is kept</h2>
      <p>
        Until you delete it. You can delete files at any time, and remove your phone number under
        Account. Deleting your account deletes your files, phone number and sign-in account. Google
        may keep backup copies for a limited time afterwards. Questions you sent by email are not
        deleted with your account; ask on the contact page to have them removed.
      </p>

      <h2>Your choices</h2>
      <p>
        To delete everything, sign in, open Account at the bottom of your files, and choose Delete
        account.
      </p>

      <h2>Questions</h2>
      <p>
        Use the <a href="/contact">contact page</a>. Your name, email address and question are sent
        by email to the person who runs codiee, through a service called Web3Forms.
      </p>
    </main>
  )
}
