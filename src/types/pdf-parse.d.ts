declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfParseOptions {
    pagerender?: (pageData: {
      getTextContent: () => Promise<{
        items: { str: string; hasEOL?: boolean; transform?: number[] }[];
      }>;
    }) => Promise<string>;
    max?: number;
  }

  interface PdfParseResult {
    numpages: number;
    numrender: number;
    text: string;
  }

  function pdfParse(
    dataBuffer: Buffer,
    options?: PdfParseOptions
  ): Promise<PdfParseResult>;

  export default pdfParse;
}
