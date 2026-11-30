/**
 * An email that may wrap, but only right after the "@" (`lucia.fernandez@` / `ejemplo.com`): a table
 * column that gets tight then wraps it where a person would, not in the middle of a word. The `<wbr>`
 * adds no character, so copying the text or searching it still sees the plain address.
 */
export const BreakableEmail = ({ email }: { email: string }) => {
  const at = email.indexOf('@');
  if (at < 1) return <>{email}</>;
  return (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </>
  );
};
