// 還沒錄音的新句子、新對手戲要不要上場。預設不要（recorded.js 換成錄好的）；網址加 ?new=1 全部上場
export const NEW = /[?&]new=1(&|$)/.test(globalThis.location?.search ?? '');
