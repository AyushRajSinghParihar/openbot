### Fixed

- A new Gemini account now connects when Google accepts the sign-in but the Gemini runtime does not finish. Before,
  OpenBot waited 5 minutes, showed "Sign-in timed out" and removed the account. On a joined server, the server must also
  be on the new version.
