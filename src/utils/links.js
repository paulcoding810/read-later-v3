const escapeMarkdown = (text) => text.replace(/([\\[\]])/g, '\\$1')

export function linksAsMarkdown(tabs) {
  return tabs
    .map(
      (tab) =>
        `- [${escapeMarkdown(tab.title || tab.url)}](${tab.url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`,
    )
    .join('\n')
}
