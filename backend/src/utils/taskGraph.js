// ==========================================================
// Task dependencies ka graph (pure functions: na DB, na req/res)
//
// graph = Map: taskId -> [jin tasks par ye depend karta hai]
//   "testing" -> ["frontend", "backend"]
// ==========================================================

/**
 * startId se nikal kar wapas startId par pahunch sakte hain? (circular dependency)
 *
 * DFS (Depth First Search): ek raaste par ant tak jao, aage raasta na mile to
 * ek kadam peeche aao aur doosra raasta dekho.
 *
 * Return: poora chakkar [start, ..., start] ya null (chakkar nahi hai)
 */
export const findCycle = (graph, startId) => {
  const visited = new Set(); // yahan se ho chuke, dobara nahi jaana
  const path = []; // abhi jis raaste par chal rahe hain

  // Recursion ki jagah apna stack: bahut lambi chain par bhi crash nahi hoga
  const stack = [{ id: startId, next: 0 }];
  path.push(startId);

  while (stack.length) {
    const current = stack[stack.length - 1];
    const neighbours = graph.get(current.id) || [];

    if (current.next >= neighbours.length) {
      stack.pop();
      path.pop();
      continue;
    }

    const id = neighbours[current.next];
    current.next += 1;

    if (id === startId) return [...path, startId];
    if (visited.has(id)) continue;

    visited.add(id);
    path.push(id);
    stack.push({ id, next: 0 });
  }

  return null;
};
