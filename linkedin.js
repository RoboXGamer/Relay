export function linkedinProfile(value = "") {
  const raw = value.trim();
  if (!raw) return "";
  const match = raw.match(
    /^(?:(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/|@?)([a-z0-9-]{1,90})\/?(?:[?#].*)?$/i,
  );
  return match ? "https://www.linkedin.com/in/" + match[1] : null;
}
