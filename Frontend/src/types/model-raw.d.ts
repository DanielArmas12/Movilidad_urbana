// Ambient module declarations for the Wavefront files imported with "?raw".
declare module '*.obj?raw' {
    const content: string;
    export default content;
}
declare module '*.mtl?raw' {
    const content: string;
    export default content;
}
