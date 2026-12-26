export type Screens = Readonly<Record<string, string>>;

export const inSection = (pathname: string, section: string) =>
  section === "/"
    ? pathname === "/"
    : pathname === section || pathname.startsWith(`${section}/`);

export function remember(
  screens: Screens,
  sections: readonly string[],
  pathname: string,
  search: string,
): Screens {
  const section = sections.find((s) => inSection(pathname, s));
  const screen = `${pathname}${search}`;
  if (section === undefined || screens[section] === screen) return screens;
  return { ...screens, [section]: screen };
}

export function destination(
  screens: Screens,
  section: string,
  pathname: string,
): string {
  return inSection(pathname, section) ? section : (screens[section] ?? section);
}
