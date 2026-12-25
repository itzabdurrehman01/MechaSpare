// The booking page writes the problem in English ("Brakes - needs help"). Show the
// part we wrote in the reader's language, and leave what the customer typed alone.
export const issueText = (t, issue = '') => {
  const free = issue.match(/^Free repair: (.*)$/s);
  if (free) return `${t('Free repair')}: ${issueText(t, free[1])}`;
  const [, label, rest] = issue.match(/^(.+?)(?: - needs help.*|(: .*))$/s) || [];
  const said = label && t(label);
  return !said || said === label ? issue : `${said}${rest || ''}`;
};
