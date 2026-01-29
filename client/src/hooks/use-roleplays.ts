import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { type Roleplay, type ChatRequest, type ChatResponse } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const guestToken = localStorage.getItem("guestToken");
  console.log("[getAuthHeaders] guestToken present:", !!guestToken);
  if (guestToken) {
    headers["Authorization"] = `Bearer ${guestToken}`;
    console.log("[getAuthHeaders] Added Authorization header");
  }
  return headers;
}

export function useRoleplays() {
  return useQuery({
    queryKey: [api.roleplays.list.path],
    queryFn: async () => {
      const res = await fetch(api.roleplays.list.path, { 
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch roleplays");
      return api.roleplays.list.responses[200].parse(await res.json());
    },
  });
}

export function useRoleplay(id: number | null) {
  return useQuery({
    queryKey: [api.roleplays.get.path, id],
    enabled: !!id,
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.roleplays.get.path, { id });
      const res = await fetch(url, { 
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (res.status === 404) throw new Error("Roleplay not found");
      if (!res.ok) throw new Error("Failed to fetch roleplay");
      return api.roleplays.get.responses[200].parse(await res.json());
    },
  });
}

interface CreateRoleplayParams {
  title?: string;
  persona?: string;
  track?: string;
  blueprintId?: number;
  scenarioContext?: string;
  discoveryQuestions?: string[];
}

export function useCreateRoleplay() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ title, persona, track, blueprintId, scenarioContext, discoveryQuestions }: CreateRoleplayParams) => {
      console.log("[useCreateRoleplay] Creating roleplay...");
      const authHeaders = getAuthHeaders();
      console.log("[useCreateRoleplay] Auth headers:", authHeaders);
      
      const res = await fetch(api.roleplays.create.path, {
        method: api.roleplays.create.method,
        headers: { 
          "Content-Type": "application/json",
          ...authHeaders,
        },
        credentials: "include",
        body: JSON.stringify({ title, persona, track, blueprintId, scenarioContext, discoveryQuestions }),
      });
      
      console.log("[useCreateRoleplay] Response status:", res.status);
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        console.log("[useCreateRoleplay] Error response:", errorData);
        throw new Error(errorData.message || "Failed to create roleplay");
      }
      return api.roleplays.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.roleplays.list.path] });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useChat() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, message }: { id: number; message: string }) => {
      const url = buildUrl(api.roleplays.chat.path, { id });
      const res = await fetch(url, {
        method: api.roleplays.chat.method,
        headers: { 
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({ message }),
      });
      
      if (!res.ok) {
        if (res.status === 404) throw new Error("Roleplay not found");
        const errorData = await res.json().catch(() => ({}));
        console.error("[useChat] Error response:", res.status, errorData);
        throw new Error(errorData.message || "Failed to send message");
      }
      
      const data = await res.json();
      return {
        roleplay: api.roleplays.chat.responses[200].shape.roleplay.parse(data.roleplay),
        message: data.message,
        discoveryProgress: data.discoveryProgress,
        finishBlocked: data.finishBlocked,
        finishBlockedReason: data.finishBlockedReason,
      };
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(
        [api.roleplays.get.path, variables.id], 
        data.roleplay
      );
      
      if (data.finishBlocked && data.finishBlockedReason) {
        toast({
          title: "Cannot Finish Yet",
          description: data.finishBlockedReason,
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Message failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
