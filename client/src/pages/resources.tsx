import { useState } from "react";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Search, 
  FileText, 
  Video, 
  BookOpen, 
  Clock, 
  Eye, 
  ExternalLink,
  Filter,
  Star,
  TrendingUp,
  Target,
  Handshake,
  MessageSquare,
  Presentation,
  Compass
} from "lucide-react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import type { Resource, ResourceType, ResourceCategory } from "@shared/schema";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const typeIcons: Record<ResourceType, typeof FileText> = {
  article: FileText,
  video: Video,
  guide: BookOpen,
};

const typeLabels: Record<ResourceType, string> = {
  article: "Article",
  video: "Video",
  guide: "Guide",
};

const categoryIcons: Record<ResourceCategory, typeof Target> = {
  prospecting: Compass,
  qualification: Target,
  negotiation: Handshake,
  closing: TrendingUp,
  objection_handling: MessageSquare,
  discovery: Search,
  presentation: Presentation,
};

const categoryLabels: Record<ResourceCategory, string> = {
  prospecting: "Prospecting",
  qualification: "Qualification",
  negotiation: "Negotiation",
  closing: "Closing",
  objection_handling: "Objection Handling",
  discovery: "Discovery",
  presentation: "Presentation",
};

const categoryColors: Record<ResourceCategory, string> = {
  prospecting: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  qualification: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  negotiation: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  closing: "bg-green-500/10 text-green-400 border-green-500/20",
  objection_handling: "bg-red-500/10 text-red-400 border-red-500/20",
  discovery: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  presentation: "bg-pink-500/10 text-pink-400 border-pink-500/20",
};

export default function ResourceLibrary() {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Build query params
  const queryParams = new URLSearchParams();
  if (searchQuery) queryParams.set("search", searchQuery);
  if (typeFilter !== "all") queryParams.set("type", typeFilter);
  if (categoryFilter !== "all") queryParams.set("category", categoryFilter);

  const { data: resources = [], isLoading } = useQuery<Resource[]>({
    queryKey: ["/api/resources", searchQuery, typeFilter, categoryFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      
      const response = await fetch(`/api/resources?${params.toString()}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch resources");
      return response.json();
    },
  });

  const featuredResources = resources.filter((r) => r.isFeatured);
  const regularResources = resources.filter((r) => !r.isFeatured);

  const ResourceCard = ({ resource, featured = false }: { resource: Resource; featured?: boolean }) => {
    const TypeIcon = typeIcons[resource.type as ResourceType];
    const CategoryIcon = categoryIcons[resource.category as ResourceCategory];
    
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
      >
        <Card className={`bg-[#111827] border-gray-800 overflow-hidden h-full ${featured ? 'ring-1 ring-primary/30' : ''}`}>
          {resource.thumbnailUrl && (
            <div className="aspect-video w-full overflow-hidden">
              <img 
                src={resource.thumbnailUrl} 
                alt={resource.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <CardContent className={`p-5 ${resource.thumbnailUrl ? '' : 'pt-5'}`}>
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-lg ${categoryColors[resource.category as ResourceCategory]}`}>
                  <CategoryIcon className="w-3.5 h-3.5" />
                </div>
                <Badge variant="secondary" className="text-xs">
                  <TypeIcon className="w-3 h-3 mr-1" />
                  {typeLabels[resource.type as ResourceType]}
                </Badge>
              </div>
              {featured && (
                <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
              )}
            </div>
            
            <h3 className="text-lg font-semibold text-white mb-2 line-clamp-2">
              {resource.title}
            </h3>
            
            <p className="text-sm text-gray-400 mb-4 line-clamp-2">
              {resource.description}
            </p>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs text-gray-500">
                {resource.readTime && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {resource.readTime} min read
                  </span>
                )}
                {resource.duration && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {resource.duration} min
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  {resource.viewCount}
                </span>
              </div>
              
              {resource.contentUrl && (
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="text-primary hover:text-primary"
                  onClick={() => window.open(resource.contentUrl!, '_blank')}
                  data-testid={`button-view-resource-${resource.id}`}
                >
                  View
                  <ExternalLink className="w-3 h-3 ml-1" />
                </Button>
              )}
            </div>
            
            {resource.tags && resource.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-gray-800">
                {resource.tags.slice(0, 3).map((tag) => (
                  <Badge 
                    key={tag} 
                    variant="outline" 
                    className="text-xs text-gray-400 border-gray-700"
                  >
                    {tag}
                  </Badge>
                ))}
                {resource.tags.length > 3 && (
                  <Badge variant="outline" className="text-xs text-gray-500 border-gray-700">
                    +{resource.tags.length - 3}
                  </Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    );
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-white">Resource Library</h1>
          <p className="text-gray-400">
            Curated articles, videos, and guides on advanced sales techniques
          </p>
        </div>

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search resources..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-[#111827] border-gray-800 text-white placeholder:text-gray-500"
              data-testid="input-search-resources"
            />
          </div>
          
          <div className="flex gap-3">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger 
                className="w-[140px] bg-[#111827] border-gray-800 text-white"
                data-testid="select-type-filter"
              >
                <Filter className="w-4 h-4 mr-2 text-gray-400" />
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent className="bg-[#1f2937] border-gray-700">
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="article">Articles</SelectItem>
                <SelectItem value="video">Videos</SelectItem>
                <SelectItem value="guide">Guides</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger 
                className="w-[180px] bg-[#111827] border-gray-800 text-white"
                data-testid="select-category-filter"
              >
                <Target className="w-4 h-4 mr-2 text-gray-400" />
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent className="bg-[#1f2937] border-gray-700">
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="prospecting">Prospecting</SelectItem>
                <SelectItem value="qualification">Qualification</SelectItem>
                <SelectItem value="discovery">Discovery</SelectItem>
                <SelectItem value="presentation">Presentation</SelectItem>
                <SelectItem value="negotiation">Negotiation</SelectItem>
                <SelectItem value="objection_handling">Objection Handling</SelectItem>
                <SelectItem value="closing">Closing</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        )}

        {/* Empty State */}
        {!isLoading && resources.length === 0 && (
          <div className="text-center py-16">
            <BookOpen className="w-16 h-16 mx-auto mb-4 text-gray-600" />
            <h3 className="text-xl font-semibold text-white mb-2">No resources found</h3>
            <p className="text-gray-400">
              {searchQuery || typeFilter !== "all" || categoryFilter !== "all"
                ? "Try adjusting your filters or search terms"
                : "Resources will appear here once they are added"}
            </p>
          </div>
        )}

        {/* Featured Resources */}
        {!isLoading && featuredResources.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-500" />
              <h2 className="text-xl font-semibold text-white">Featured Resources</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {featuredResources.map((resource) => (
                <ResourceCard key={resource.id} resource={resource} featured />
              ))}
            </div>
          </div>
        )}

        {/* All Resources */}
        {!isLoading && regularResources.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-white">All Resources</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {regularResources.map((resource) => (
                <ResourceCard key={resource.id} resource={resource} />
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
