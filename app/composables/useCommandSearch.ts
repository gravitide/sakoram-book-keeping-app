/** Whether Ctrl+K search is open. Shared by the sidebar, title bar and dialog. */
export const useCommandSearch = () => useState("command-search-open", () => false);
