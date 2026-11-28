declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
  }
}

declare module "pdfjs-dist/build/pdf.mjs" {
  export const GlobalWorkerOptions: { workerSrc: string };
  export function getDocument(input: { data: Uint8Array }): {
    promise: Promise<{
      numPages: number;
      getPage(pageNumber: number): Promise<{
        getTextContent(): Promise<{
          items: Array<{ str?: string; transform?: number[] }>;
        }>;
      }>;
    }>;
  };
}
