import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getReviewCounts } from "../services/reviewService";
import useTaskEvents from "./useTaskEvents";

// Sidebar ka "Review Inbox" badge. Page badalne par aur kisi task me
// badlav hone par taaza hota hai.
export default function useReviewCounts() {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState({ isAdmin: false, reviews: 0, extensions: 0 });

  const refresh = useCallback(async () => {
    try {
      const res = await getReviewCounts();
      setCounts(res.data.data);
    } catch {
      // Badge zaroori nahi hai: purana number rehne do
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, pathname]);
  useTaskEvents(refresh);

  return counts;
}
