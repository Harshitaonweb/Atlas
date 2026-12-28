import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Send, X, Loader2, Bot, Info } from 'lucide-react';
import { useAtlasStore } from '@/lib/store';
import clsx from 'clsx';

const SUGGESTED_QUERIES = [
  "Which areas are most vulnerable to flooding?",
  "Show me areas with poor air quality",
  "What happens if this road is closed?",
  "Compare infrastructure accessibility",
  "Where should new hospitals be built?",
];

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sources?: string[];
}

export default function AiAssistant() {
  const { aiPanelOpen, setAiPanelOpen } = useAtlasStore();
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'I am ATLAS AI, your urban intelligence assistant. I can help you analyze the city, understand geographical patterns, and simulate scenarios. What would you like to know about Patna?',
      timestamp: new Date(),
    },
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: query,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuery('');
    setIsLoading(true);

    // Simulate AI response (in production, call actual API)
    setTimeout(() => {
      const responses: Record<string, string> = {
        'flooding': 'Based on elevation data and proximity to the Ganga River, the most vulnerable areas include neighborhoods in the northern floodplain. Areas below 50m elevation within 2km of the river have the highest risk scores. Key factors include historical flood frequency, drainage capacity, and terrain slope.',
        'air quality': 'Air quality monitoring shows elevated PM2.5 levels in the central commercial district and areas near major intersections. The highest readings are in Ashok Rajpath and Frazer Road areas. Air quality improves significantly in the southern residential zones.',
        'road closure': 'I can help you analyze road closure impacts. Select a road on the map and I will calculate alternative routes, estimated delays, and affected areas using the OSRM routing engine.',
        'infrastructure': 'Infrastructure accessibility analysis shows that 85% of the population is within 5km of a hospital. However, coverage gaps exist in the eastern suburbs. Public school coverage is at 72%, with recommended locations for new facilities in underserved areas.',
      };

      const lowerQuery = query.toLowerCase();
      let response = 'I understand you are asking about "' + query + '". My analytical tools can provide detailed information about traffic patterns, flood vulnerability, environmental conditions, and infrastructure coverage. Could you be more specific about what aspect interests you?';

      for (const [key, value] of Object.entries(responses)) {
        if (lowerQuery.includes(key)) {
          response = value;
          break;
        }
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response,
        timestamp: new Date(),
        sources: ['OpenStreetMap', 'Open-Meteo', 'PostGIS Analysis'],
      };

      setMessages((prev) => [...prev, assistantMessage]);
      setIsLoading(false);
    }, 1500);
  };

  const handleSuggestedQuery = (q: string) => {
    setQuery(q);
  };

  return (
    <AnimatePresence>
      {aiPanelOpen && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className="fixed bottom-4 right-80 w-[420px] max-h-[600px] bg-atlas-bg-panel/95 backdrop-blur-xl rounded-2xl border border-atlas-surface shadow-2xl overflow-hidden z-30"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-atlas-surface/50">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-br from-atlas-cyan to-atlas-blue rounded-xl flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-atlas-bg" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-atlas-text-primary">ATLAS AI</h3>
                <p className="text-xs text-atlas-text-muted">Urban Intelligence Assistant</p>
              </div>
            </div>
            <button
              onClick={() => setAiPanelOpen(false)}
              className="p-1.5 hover:bg-atlas-surface rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-atlas-text-secondary" />
            </button>
          </div>

          {/* Messages */}
          <div className="h-[320px] overflow-y-auto p-4 space-y-4">
            {messages.map((message) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={clsx(
                  'flex items-start space-x-2',
                  message.role === 'user' && 'flex-row-reverse'
                )}
              >
                <div className={clsx(
                  'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                  message.role === 'assistant'
                    ? 'bg-atlas-cyan/20'
                    : 'bg-atlas-surface'
                )}>
                  {message.role === 'assistant' ? (
                    <Bot className="w-4 h-4 text-atlas-cyan" />
                  ) : (
                    <span className="text-xs font-bold text-atlas-text-secondary">U</span>
                  )}
                </div>
                <div className={clsx(
                  'max-w-[280px] px-4 py-2.5 rounded-2xl',
                  message.role === 'assistant'
                    ? 'bg-atlas-surface rounded-tl-none'
                    : 'bg-atlas-cyan text-atlas-bg rounded-tr-none'
                )}>
                  <p className="text-sm leading-relaxed">{message.content}</p>
                  {message.sources && message.sources.length > 0 && (
                    <div className="flex items-center space-x-1 mt-2 pt-2 border-t border-atlas-text-muted/20">
                      <Info className="w-3 h-3 text-atlas-text-muted" />
                      <span className="text-[10px] text-atlas-text-muted">
                        {message.sources.join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center space-x-2"
              >
                <div className="w-8 h-8 rounded-full bg-atlas-cyan/20 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-atlas-cyan animate-spin" />
                </div>
                <div className="bg-atlas-surface px-4 py-2.5 rounded-2xl rounded-tl-none">
                  <p className="text-sm text-atlas-text-secondary">Analyzing...</p>
                </div>
              </motion.div>
            )}
          </div>

          {/* Suggested Queries */}
          {messages.length <= 2 && (
            <div className="px-4 pb-2">
              <p className="text-xs text-atlas-text-muted mb-2">Suggested queries:</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUERIES.map((sq, i) => (
                  <button
                    key={i}
                    onClick={() => handleSuggestedQuery(sq)}
                    className="px-3 py-1.5 bg-atlas-surface hover:bg-atlas-cyan/10 border border-atlas-surface hover:border-atlas-cyan/50 rounded-full text-xs text-atlas-text-secondary hover:text-atlas-cyan transition-all"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-4 border-t border-atlas-surface/50">
            <div className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask about the city..."
                className="w-full bg-atlas-bg-secondary border border-atlas-surface rounded-xl pl-4 pr-12 py-3 text-sm text-atlas-text-primary placeholder-atlas-text-muted focus:outline-none focus:border-atlas-cyan focus:ring-1 focus:ring-atlas-cyan transition-all"
              />
              <button
                type="submit"
                disabled={!query.trim() || isLoading}
                className="absolute right-2 top-1/2 transform -translate-y-1/2 p-2 bg-atlas-cyan hover:bg-atlas-cyan/80 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                <Send className="w-4 h-4 text-atlas-bg" />
              </button>
            </div>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}