declare module 'lzma' {
  interface LzmaApi {
    decompress(input: Uint8Array | Buffer | string): string | Uint8Array
  }
  const lzma: LzmaApi
  export default lzma
}
