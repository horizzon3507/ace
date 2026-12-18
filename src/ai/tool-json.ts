const MAX_MISSING_CLOSERS = 3;

export function parseToolJson(text: string, recoverArguments = false): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const start = recoverArguments && !text.startsWith('[') ? text.indexOf('{') : 0;
    if (start < 0) throw error;

    let insideString = false;
    let chunkStart = start;
    let repaired = '';
    const closers: string[] = [];
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (insideString) {
        if (ch === '\\') i++;
        else if (ch === '"') insideString = false;
      } else if (ch === '"') {
        insideString = true;
      } else if (ch === '{' || ch === '[') {
        closers.push(ch === '{' ? '}' : ']');
      } else if (ch === '}' || ch === ']') {
        if (closers.pop() !== ch) throw error;
        if (!closers.length) {
          if (!recoverArguments && i !== text.length - 1) throw error;
          return JSON.parse(repaired + text.slice(chunkStart, i + 1));
        }
      } else if (ch === ',') {
        let next = i + 1;
        while (next < text.length && /\s/.test(text[next])) next++;
        if (next === text.length || text[next] === '}' || text[next] === ']') {
          repaired += text.slice(chunkStart, i);
          chunkStart = next;
        }
        i = next - 1;
      }
    }
    if (!recoverArguments || insideString || !closers.length || closers.length > MAX_MISSING_CLOSERS) {
      throw error;
    }
    return JSON.parse(repaired + text.slice(chunkStart) + closers.reverse().join(''));
  }
}
