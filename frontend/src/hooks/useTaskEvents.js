import { useEffect, useRef } from "react";
import socket from "../socket/socket";

const EVENTS = [
  "task-created",
  "task-updated",
  "task-deleted",
  "task-submitted",
  "task-reviewed",
  "tasks-reassigned",
];

/**
 * Kisi bhi project ka task badle to refresh() chalao.
 * Ek saath kai events aayen to thoda ruk kar sirf ek baar.
 */
export default function useTaskEvents(refresh, delay = 400) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });

  useEffect(() => {
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), delay);
    };
    EVENTS.forEach((event) => socket.on(event, schedule));
    return () => {
      clearTimeout(timer);
      EVENTS.forEach((event) => socket.off(event, schedule));
    };
  }, [delay]);
}
