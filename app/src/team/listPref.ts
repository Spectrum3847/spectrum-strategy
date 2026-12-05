const key = "ss.team.listHidden";

export function readListHidden(): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeListHidden(hidden: boolean) {
  try {
    localStorage.setItem(key, hidden ? "1" : "0");
  } catch {
  }
}
