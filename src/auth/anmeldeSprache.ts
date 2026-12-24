// Neues Konto: die Sprache der Seite mitgeben (user_metadata.sprache, wie die Apps). Danach richten sich die Mails „Adresse bestätigen“
// und „Passwort vergessen“, und die App beginnt in derselben Sprache. Auf Deutsch geht nichts mit, dort bleibt die Anfrage wie sie war.
export const anmeldeSprache = (sprache: string): { data?: { sprache: string } } => (sprache === 'de' ? {} : { data: { sprache } });
