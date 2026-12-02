/**
 * Web app: paparkan index.html (paparan Takwim dari GitHub).
 * Fail ini diurus dari GitHub; jangan edit terus dalam editor Apps Script.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Takwim SPBM 2026 - PPD Subis')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
