import { useState, useRef, useCallback } from "react";
import { apiRequest } from "@/lib/queryClient";

interface UseDIDTalksOptions {
  onVideoReady?: (videoUrl: string) => void;
  onError?: (error: string) => void;
  pollInterval?: number;
  maxPollAttempts?: number;
}

export function useDIDTalks(options: UseDIDTalksOptions = {}) {
  const {
    onVideoReady,
    onError,
    pollInterval = 1000,
    maxPollAttempts = 30
  } = options;

  const [isGenerating, setIsGenerating] = useState(false);
  const [currentVideoUrl, setCurrentVideoUrl] = useState<string | null>(null);
  const pollCountRef = useRef(0);
  const pollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const cleanup = useCallback(() => {
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    pollCountRef.current = 0;
  }, []);

  const pollTalkStatus = useCallback(async (talkId: string) => {
    try {
      pollCountRef.current++;
      
      if (pollCountRef.current > maxPollAttempts) {
        cleanup();
        setIsGenerating(false);
        onError?.("Video generation timed out");
        return;
      }

      const response = await apiRequest("GET", `/api/talks/${talkId}/status`);
      const data = await response.json();

      console.log(`[DIDTalks] Poll ${pollCountRef.current}: status=${data.status}`);

      if (data.status === "done" && data.resultUrl) {
        cleanup();
        setIsGenerating(false);
        setCurrentVideoUrl(data.resultUrl);
        onVideoReady?.(data.resultUrl);
      } else if (data.status === "error") {
        cleanup();
        setIsGenerating(false);
        onError?.("Video generation failed");
      } else {
        pollTimeoutRef.current = setTimeout(() => pollTalkStatus(talkId), pollInterval);
      }
    } catch (error) {
      console.error("[DIDTalks] Error polling status:", error);
      cleanup();
      setIsGenerating(false);
      onError?.("Failed to check video status");
    }
  }, [maxPollAttempts, pollInterval, onVideoReady, onError, cleanup]);

  const generateTalkVideo = useCallback(async (params: {
    text: string;
    sourceUrl: string;
    voiceId?: string;
    gender?: "male" | "female";
    region?: string;
  }) => {
    try {
      cleanup();
      setIsGenerating(true);
      console.log("[DIDTalks] Creating talk video...");

      const response = await apiRequest("POST", "/api/talks/create", params);
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to create talk");
      }

      const data = await response.json();
      console.log("[DIDTalks] Talk created:", data.talkId);

      if (data.resultUrl) {
        setIsGenerating(false);
        setCurrentVideoUrl(data.resultUrl);
        onVideoReady?.(data.resultUrl);
      } else {
        pollCountRef.current = 0;
        pollTalkStatus(data.talkId);
      }

      return data.talkId;
    } catch (error: any) {
      console.error("[DIDTalks] Error creating talk:", error);
      setIsGenerating(false);
      onError?.(error?.message || "Failed to create talk video");
      return null;
    }
  }, [cleanup, pollTalkStatus, onVideoReady, onError]);

  return {
    generateTalkVideo,
    isGenerating,
    currentVideoUrl,
    cleanup
  };
}
