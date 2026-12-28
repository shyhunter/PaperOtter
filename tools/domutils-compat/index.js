// domutils 4.1 with the six type guards that domutils 3 re-exported from
// domhandler. cheerio-select 2.1.0 and css-select 5 still call DomUtils.isTag,
// so plain domutils 4 crashes them. Nothing else is missing (findOneChild went
// too, but no consumer uses it).
// ponytail: shim until cheerio-select/css-select ship on domutils >= 4.1; then
// delete this folder and the "domutils" override under "cheerio".
export * from "domutils-4";
export { hasChildren, isCDATA, isComment, isDocument, isTag, isText } from "domhandler";
