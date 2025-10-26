'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { LayoutGrid, X, Camera, Loader, CircleDot, Volume2, Sparkles } from "lucide-react";
import { GoogleGenerativeAI } from "@google/generative-ai";

const FILTER_OPTIONS = [
  { id: "normal", label: "Normal", className: "filter-normal" },
  { id: "xray", label: "X-Ray", className: "filter-xray" },
  {
    id: "cowboy-hat",
    label: "Cowboy Hat",
    className: "filter-normal",
    imageSrc: "/filters/Cowboy.png",
    overlayClassName: "filter-overlay-cowboy",
  },
  {
    id: "space-helmet",
    label: "Space Helmet",
    className: "filter-normal",
    imageSrc: "/filters/Space.png",
    overlayClassName: "filter-overlay-space-helmet",
  },
  {
    id: "combo-style",
    label: "Cowboy & Space",
    className: "filter-normal",
    imageSrc: "/filters/Space_cowboy.png",
    overlayClassName: "filter-overlay-cowboy-space",
  },
  { id: "rowdy", label: "Rowdy", className: "filter-normal" },
  {
    id: "space-pibble",
    label: "Space Pibb",
    className: "filter-normal",
    imageSrc: "/filters/spacepib.png",
    overlayClassName: "filter-overlay-space-pibb",
    overlayCopies: 5,
  },
  { id: "nebula-glow", label: "Nebula Glow", className: "filter-nebula-glow" },
  {
    id: "cosmic-horizon",
    label: "Cosmic Horizon",
    className: "filter-cosmic-horizon",
    useSpaceBackground: true,
  },
] satisfies {
  id: string;
  label: string;
  className?: string;
  useSpaceBackground?: boolean;
  imageSrc?: string;
  overlayClassName?: string;
  overlayCopies?: number;
}[];

type FrameCrop = {
  width: number;
  height: number;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
};

function CameraPreview({
  stream,
  className,
}: {
  stream: MediaStream | null;
  className?: string;
}) {
  const previewRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoEl = previewRef.current;
    if (!videoEl) return;

    if (stream) {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      videoEl.play().catch(() => undefined);
    } else {
      videoEl.srcObject = null;
    }

    return () => {
      if (videoEl) {
        videoEl.pause();
        videoEl.srcObject = null;
      }
    };
  }, [stream]);

  return (
    <video
      ref={previewRef}
      autoPlay
      playsInline
      muted
      className={`h-full w-full object-cover ${className ?? ""}`}
      style={{ transform: "scaleX(-1)" }}
    />
  );
}

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [panelView, setPanelView] = useState<"insights" | "cosmic-pal">("cosmic-pal");
  const [showFilterPicker, setShowFilterPicker] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<string>("normal");
  const [insights, setInsights] = useState<{
    thoughts: string;
    suggestions: string[];
    sceneElements: string[];
  } | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [capturedImageData, setCapturedImageData] = useState<string | null>(null);
  const [facialExpression, setFacialExpression] = useState<string | null>(null);
  const [facialExpressionVisual, setFacialExpressionVisual] = useState<{
    image: string;
    description: string;
  } | null>(null);
  const [expressionLoading, setExpressionLoading] = useState(false);
  const [generatedDescription, setGeneratedDescription] = useState<string | null>(null);
  const [descriptionAudioLoading, setDescriptionAudioLoading] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [isMobilePhone, setIsMobilePhone] = useState(false);
  const [showMobileWarning, setShowMobileWarning] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hasExpressionResult = Boolean(facialExpression || facialExpressionVisual);

  useEffect(() => {
    const checkMobilePhone = () => {
      const userAgent = navigator.userAgent.toLowerCase();
      const isMobile = /iphone|android|windows phone|blackberry|opera mini/.test(userAgent);
      const isTablet = /ipad|android(?!.*mobile)|tablet/.test(userAgent);
      const isPhone = isMobile && !isTablet;
      
      if (isPhone) {
        setIsMobilePhone(true);
        setShowMobileWarning(true);
      }
    };

    checkMobilePhone();
  }, []);

  const readInsightsAloud = useCallback(async () => {
    if (!insights) return;

    setAudioLoading(true);
    try {
      const apiKey = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;
      if (!apiKey) {
        alert("ElevenLabs API key not configured");
        return;
      }

      const textToSpeak = [
        insights.thoughts,
        ...insights.suggestions,
      ]
        .filter(Boolean)
        .join(" ");

      if (!textToSpeak) {
        alert("No text to read");
        return;
      }

      const response = await fetch("https://api.elevenlabs.io/v1/text-to-speech/o3VpiaQ9JcGIFpOrkHHf", {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: textToSpeak,
          model_id: "eleven_monolingual_v1",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("ElevenLabs error response:", response.status, errorText);
        throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.play();
    } catch (error) {
      console.error("Error reading insights aloud:", error);
      alert("Failed to read insights aloud. Check your API key.");
    } finally {
      setAudioLoading(false);
    }
  }, [insights]);

  const activeFilter = useMemo(
    () => FILTER_OPTIONS.find((option) => option.id === selectedFilter),
    [selectedFilter]
  );

  const prepareCanvasWithSquareFrame = useCallback(
    (ctx: CanvasRenderingContext2D): FrameCrop | null => {
      const video = videoRef.current;
      if (!video?.videoWidth || !video?.videoHeight) return null;

      const size = Math.min(video.videoWidth, video.videoHeight);
      if (size <= 0) return null;

      const sourceX = (video.videoWidth - size) / 2;
      const sourceY = (video.videoHeight - size) / 2;

      ctx.canvas.width = size;
      ctx.canvas.height = size;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(video, sourceX, sourceY, size, size, 0, 0, size, size);

      return {
        width: size,
        height: size,
        sourceX,
        sourceY,
        sourceWidth: size,
        sourceHeight: size,
      };
    },
    []
  );

  const drawFilterOverlay = useCallback(
    async (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      if (!activeFilter) return;

      ctx.save();

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement>((resolve) => {
          const img = new window.Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(img);
          img.src = src;
        });

      if (activeFilter.useSpaceBackground) {
        const spaceBg = await loadImage("/spaceBackground/dwb2_1doq_190515.png");
        ctx.drawImage(spaceBg, 0, 0, width, height);

        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, "rgba(0,0,0,0.25)");
        gradient.addColorStop(0.6, "rgba(0,0,0,0.05)");
        gradient.addColorStop(1, "rgba(0,0,0,0.65)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      }

      if (activeFilter.imageSrc) {
        const overlayImage = await loadImage(activeFilter.imageSrc);

        switch (activeFilter.id) {
          case "cowboy-hat": {
            const hatWidth = width * 0.3;
            const hatHeight = (overlayImage.height / overlayImage.width) * hatWidth;
            const hatX = width / 2 - hatWidth / 2;
            const hatY = height * 0.18 - hatHeight / 2;
            ctx.drawImage(overlayImage, hatX, hatY, hatWidth, hatHeight);
            break;
          }
          case "space-helmet": {
            const helmetWidth = width * 0.65;
            const helmetHeight = (overlayImage.height / overlayImage.width) * helmetWidth;
            const helmetX = width / 2 - helmetWidth / 2;
            const helmetY = height / 2 - helmetHeight / 2;
            ctx.drawImage(overlayImage, helmetX, helmetY, helmetWidth, helmetHeight);
            break;
          }
          case "combo-style": {
            const comboWidth = width * 1.0;
            const comboHeight = (overlayImage.height / overlayImage.width) * comboWidth;
            const comboX = width / 2 - comboWidth / 2;
            const comboY = height * 0.7 - comboHeight / 2;
            ctx.drawImage(overlayImage, comboX, comboY, comboWidth, comboHeight);
            break;
          }
          case "space-pibble": {
            const positions = [
              { x: width * 0.15, y: height * 0.12, scale: 0.35 },
              { x: width * 0.85, y: height * 0.18, scale: 0.28 },
              { x: width * 0.5, y: height * 0.88, scale: 0.22 },
              { x: width * 0.08, y: height * 0.75, scale: 0.18 },
              { x: width * 0.92, y: height * 0.65, scale: 0.14 },
            ];

            positions.slice(0, activeFilter.overlayCopies ?? positions.length).forEach((pos) => {
              const drawWidth = width * pos.scale;
              const drawHeight = (overlayImage.height / overlayImage.width) * drawWidth;
              ctx.drawImage(overlayImage, pos.x - drawWidth / 2, pos.y - drawHeight / 2, drawWidth, drawHeight);
            });
            break;
          }
          default: {
            const defaultWidth = width * 0.6;
            const defaultHeight = (overlayImage.height / overlayImage.width) * defaultWidth;
            const defaultX = width / 2 - defaultWidth / 2;
            const defaultY = height * 0.6 - defaultHeight / 2;
            ctx.drawImage(overlayImage, defaultX, defaultY, defaultWidth, defaultHeight);
            break;
          }
        }
      }

      ctx.restore();
    },
    [activeFilter]
  );

  const applyVideoFilters = useCallback(
    (ctx: CanvasRenderingContext2D, frame: FrameCrop | null) => {
      if (!videoRef.current || !frame) return;

      switch (selectedFilter) {
        case "xray": {
          ctx.save();
          ctx.filter = "invert(0.9) brightness(1.2) hue-rotate(180deg)";
          ctx.drawImage(
            videoRef.current,
            frame.sourceX,
            frame.sourceY,
            frame.sourceWidth,
            frame.sourceHeight,
            0,
            0,
            frame.width,
            frame.height
          );
          ctx.restore();
          break;
        }
        case "nebula-glow": {
          ctx.save();
          ctx.filter = "saturate(1.8) brightness(1.1) contrast(1.15) hue-rotate(200deg) drop-shadow(0 0 12px rgba(120, 90, 255, 0.35))";
          ctx.drawImage(
            videoRef.current,
            frame.sourceX,
            frame.sourceY,
            frame.sourceWidth,
            frame.sourceHeight,
            0,
            0,
            frame.width,
            frame.height
          );
          ctx.restore();
          break;
        }
        default: {
          break;
        }
      }
    },
    [selectedFilter]
  );

  const generateInsights = useCallback(async () => {
    if (isMobilePhone) {
      setToastMessage("AI features unavailable on mobile. Use desktop for full experience.");
      return;
    }
    if (!videoRef.current || !canvasRef.current) return;

    setInsightsLoading(true);
    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const frame = prepareCanvasWithSquareFrame(ctx);
      if (!frame) return;

      applyVideoFilters(ctx, frame);
      await drawFilterOverlay(ctx, frame.width, frame.height);

      const fullImageData = canvas.toDataURL("image/jpeg");
      setCapturedImageData(fullImageData);
      const imageData = fullImageData.split(",")[1];

      if (videoRef.current) {
        videoRef.current.pause();
      }
      setCameraActive(false);

      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
      if (!apiKey) {
        setInsights({
          thoughts: "Please set NEXT_PUBLIC_GEMINI_API_KEY environment variable",
          suggestions: [],
          sceneElements: [],
        });
        return;
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

      const prompt = `Analyze this image and provide insights. Return a JSON object with exactly this structure:
{
  "thoughts": "A concise overall thought about the image",
  "suggestions": ["suggestion 1"],
  "sceneElements": ["element 1", "element 2", "element 3", "element 4"]
}

Guidelines:
- thoughts: Provide a polished summary in two sentences if possible (three sentences max).
- suggestions: Only one tailored recommendation based on the scene or person.
  * Anchor the suggestion in a cowboy, space, or space-cowboy theme (mention terms like "cowboy", "space", "galaxy", "cosmic", etc.)
  * If wearing headphones, suggest a cosmic-country playlist or similar themed music
  * If looks sad, suggest a comforting space-saloon activity
  * If looks tired, recommend rest framed as downtime on a star ranch
  * If smiling, suggest a celebratory cowboy-in-space activity
  * If the subject has hands raised or appears to be celebrating (with or without a smile), highlight their energy and propose a triumphant cosmic-cowboy moment (e.g., meteor-lasso showdown, zero-gravity hoedown, nebula rodeo)
  * Keep the suggestion practical, specific, and on-theme
  * When choosing between equally good celebratory recommendations, vary the exact wording so repeated captures feel fresh—select randomly from your internal idea list while staying within these themes
- sceneElements: Identify up to four key objects, items, or environmental elements visible in the scene (e.g., "computer monitor", "coffee cup", "window", "desk", "plants", "lighting")

Return ONLY valid JSON, no markdown or extra text.`;

      const response = await model.generateContent([
        {
          inlineData: {
            data: imageData,
            mimeType: "image/jpeg",
          },
        },
        { text: prompt },
      ]);

      const text = response.response.text();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);

        const sanitizeList = (input: unknown, limit = Infinity) => {
          if (!Array.isArray(input)) return [] as string[];
          return input
            .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            .map((item) => item.trim())
            .slice(0, limit);
        };

        const sanitizeThought = (input: unknown) => {
          if (typeof input !== "string") return "";
          const sentences = input.trim().split(/(?<=[.!?])\s+/).filter(Boolean);
          if (sentences.length <= 3) {
            return sentences.join(" ");
          }
          return sentences.slice(0, 3).join(" ");
        };

        const fallbackSuggestions = [
          "Spin up a space-cowboy playlist and let the cosmic twang recharge you.",
          "Kick off a zero-gravity line dance to celebrate the moment.",
          "Boot up a meteor-lasso showdown soundtrack while you soak in the victory.",
          "Cue a cosmic rodeo remix and ride the stellar vibe forward.",
        ];

        const sanitizeSuggestions = (input: unknown) => {
          const suggestions = sanitizeList(input, 1);
          if (suggestions.length === 0) {
            const randomFallback = fallbackSuggestions[Math.floor(Math.random() * fallbackSuggestions.length)] ?? fallbackSuggestions[0];
            return [randomFallback];
          }

          const suggestion = suggestions[0];
          const themedSuggestion = /cowboy|space|cosmic|galaxy|star/i.test(suggestion)
            ? suggestion
            : `${suggestion} Saddle up for a cosmic trail ride while you do!`;

          const cleaned = themedSuggestion.trim().replace(/\s+/g, " ");
          return [/[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`];
        };

        const sanitizedInsights = {
          thoughts: sanitizeThought(parsed.thoughts) || "",
          suggestions: sanitizeSuggestions(parsed.suggestions),
          sceneElements: sanitizeList(parsed.sceneElements, 4),
        };

        setInsights(sanitizedInsights);
      }
    } catch (error) {
      console.error("Error generating insights:", error);
      setInsights({
        thoughts: error instanceof Error ? error.message : "Unknown error",
        suggestions: [],
        sceneElements: [],
      });
    } finally {
      setInsightsLoading(false);
    }
  }, [applyVideoFilters, drawFilterOverlay]);

  const speakExpressionDescription = useCallback(async (expression: string, description: string) => {
    setDescriptionAudioLoading(true);
    setToastMessage("Generating audio...");
    try {
      const apiKey = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;
      console.log("API Key present:", !!apiKey, "Key length:", apiKey?.length);
      if (!apiKey) {
        setToastMessage("ElevenLabs API key not configured");
        return;
      }

      const textToSpeak = `${expression}. ${description}`;

      const response = await fetch("https://api.elevenlabs.io/v1/text-to-speech/o3VpiaQ9JcGIFpOrkHHf", {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: textToSpeak,
          model_id: "eleven_monolingual_v1",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("ElevenLabs error response:", response.status, errorText);
        throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.play();
      setToastMessage(null);
    } catch (error) {
      console.error("Error speaking description:", error);
      setToastMessage("Failed to generate audio");
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setDescriptionAudioLoading(false);
    }
  }, []);

  const generateExpressionDescription = useCallback(async (expression: string) => {
    try {
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
      if (!apiKey) return null;

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

      const prompt = `Create a single, concise space-cowboy themed description for someone with a "${expression}" facial expression. 
The description should be 1-2 sentences, whimsical, and incorporate space/cowboy/cosmic themes.
Return ONLY the description text, no JSON or extra formatting.`;

      const response = await model.generateContent(prompt);
      const description = response.response.text().trim();
      setGeneratedDescription(description);
      return description;
    } catch (error) {
      console.error("Error generating description:", error);
      return null;
    }
  }, []);

  const detectFacialExpression = useCallback(async () => {
    if (isMobilePhone) {
      setToastMessage("AI features unavailable on mobile. Use desktop for full experience.");
      return;
    }
    if (!videoRef.current || !canvasRef.current) return;

    setExpressionLoading(true);
    setFacialExpression(null);
    setFacialExpressionVisual(null);
    setGeneratedDescription(null);

    const ALLOWED_EXPRESSIONS = [
      "Smiling",
      "Smiling 2",
      "Frowning",
      "Laughing",
      "Thinking",
      "Holding Laugh",
      "Neutral",
      "Shocked",
      "Impressed",
    ] as const;

    const failureVisual = {
      image: "/filters/spacepib.png",
      description: "Cosmic Pal hit a glitch, so Space Pibb is keeping you company for now. Try again in a moment!",
    };

    const setFailureState = (message: string) => {
      setFacialExpression(message);
      setFacialExpressionVisual(failureVisual);
    };

    const expressionVisuals: Record<(typeof ALLOWED_EXPRESSIONS)[number], { image: string; description: string }> = {
      Smiling: {
        image: "/reactions/smiling.JPG",
        description: "You’re grinning like a starbound rancher who just roped a comet.",
      },
      "Smiling 2": {
        image: "/reactions/Smiling2.jpg",
        description: "A warm glow—like swapping stories beside a nebula campfire.",
      },
      Frowning: {
        image: "/reactions/Frowning.jpg",
        description: "Brows cinched tight, as if your lasso snagged a rogue satellite.",
      },
      Laughing: {
        image: "/reactions/Laughing.jpg",
        description: "Laughing louder than jet spurs kicking across the Milky Way." ,
      },
      Thinking: {
        image: "/reactions/Thinking.jpg",
        description: "Plotting the next hyperspace cattle drive, no doubt.",
      },
      "Holding Laugh": {
        image: "/reactions/Holding_laugh.jpg",
        description: "Holstering that giggle before it rockets out of the airlock.",
      },
      Neutral: {
        image: "/reactions/neutral.jpg",
        description: "Calm as a rider leaning on the rail of a lunar corral.",
      },
      Shocked: {
        image: "/reactions/Shocked.jpg",
        description: "Eyes wide like you just caught rustlers siphoning oxygen tanks!",
      },
      Impressed: {
        image: "/reactions/Astonished.jpg",
        description: "Stunned by the show—maybe a comet just pulled a barrel roll.",
      },
    };

    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setFailureState("Expression preview unavailable");
        return;
      }

      const frame = prepareCanvasWithSquareFrame(ctx);
      if (!frame) {
        setFailureState("Expression preview unavailable");
        return;
      }

      applyVideoFilters(ctx, frame);
      await drawFilterOverlay(ctx, frame.width, frame.height);

      const fullImageData = canvas.toDataURL("image/jpeg");
      setCapturedImageData(fullImageData);
      const imageData = fullImageData.split(",")[1];

      if (videoRef.current) {
        videoRef.current.pause();
      }
      setCameraActive(false);

      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
      if (!apiKey) {
        setFailureState("Gemini API key missing");
        return;
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

      const prompt = `Identify the person's facial expression in this image. Respond with STRICT JSON matching this schema:
{"expression": "expression name"}

Choose the expression from this list only:
${ALLOWED_EXPRESSIONS.join(", ")}

Pick the single best match. Return only the JSON object.`;

      const response = await model.generateContent([
        {
          inlineData: {
            data: imageData,
            mimeType: "image/jpeg",
          },
        },
        { text: prompt },
      ]);

      const text = response.response.text();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        setFailureState("Could not read expression");
        return;
      }

      const parsed = JSON.parse(jsonMatch[0]);
      const detectedExpression = typeof parsed.expression === "string" ? parsed.expression.trim() : "";

      if (!ALLOWED_EXPRESSIONS.includes(detectedExpression as (typeof ALLOWED_EXPRESSIONS)[number])) {
        setFailureState("Could not match expression");
        return;
      }

      const expressionKey = detectedExpression as (typeof ALLOWED_EXPRESSIONS)[number];
      setFacialExpression(expressionKey);
      setFacialExpressionVisual(expressionVisuals[expressionKey]);

      // Generate dynamic description
      const generatedDesc = await generateExpressionDescription(expressionKey);
      if (generatedDesc) {
        setGeneratedDescription(generatedDesc);
      }
    } catch (error) {
      console.error("Error detecting expression:", error);
      setFailureState("Error detecting expression");
    } finally {
      setExpressionLoading(false);
    }
  }, [generateExpressionDescription]);

  const captureImage = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const frame = prepareCanvasWithSquareFrame(ctx);
    if (!frame) return;

    applyVideoFilters(ctx, frame);
    await drawFilterOverlay(ctx, frame.width, frame.height);

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `cosmic-cam-${Date.now()}.png`;
    link.click();
  }, [applyVideoFilters, drawFilterOverlay, prepareCanvasWithSquareFrame]);

  const shutdownStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this environment.");
      setCameraActive(false);
      setIsInitializing(false);
      return;
    }

    setIsInitializing(true);
    setError(null);
    setCameraActive(false);
    shutdownStream();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });

      streamRef.current = stream;

      const videoElement = videoRef.current;
      if (videoElement) {
        videoElement.srcObject = stream;
        await videoElement.play().catch(() => undefined);
      }

      setCameraActive(true);
    } catch (err) {
      console.error("Camera access failed:", err);
      setError("Camera access is necessary for this app.");
    } finally {
      setIsInitializing(false);
    }
  }, [shutdownStream]);

  const resetCapturedFrame = useCallback(() => {
    setCapturedImageData(null);
    setFacialExpression(null);
    setFacialExpressionVisual(null);
    setGeneratedDescription(null);
    // Keep the current panel view (insights or cosmic-pal)
    if (videoRef.current) {
      videoRef.current.play().catch(() => undefined);
    }
    if (streamRef.current) {
      setCameraActive(true);
    } else {
      startCamera();
    }
  }, [startCamera]);

  const handlePanelSwitch = useCallback(
    (view: "insights" | "cosmic-pal") => {
      if (panelView !== view) {
        setPanelView(view);
      }

      if (!cameraActive) {
        resetCapturedFrame();
      }
    },
    [panelView, cameraActive, resetCapturedFrame]
  );

  useEffect(() => {
    startCamera();

    return () => {
      shutdownStream();
    };
  }, [startCamera, shutdownStream]);

  return (
    <>
      <main ref={appRef} className="flex h-screen w-full flex-col bg-black p-2 text-neutral-100 md:p-3">
      <div className="flex h-12 items-center justify-between md:h-16">
        <h1 className="cosmic-title text-2xl font-bold text-neutral-100 md:text-4xl">Cosmic Cam</h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowGeminiModal(true)}
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-900 text-neutral-400 transition hover:border-neutral-600 hover:text-white"
            aria-label="Thank you Gemini"
          >
            <Sparkles className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={captureImage}
            disabled={!cameraActive}
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-900 text-neutral-400 transition disabled:opacity-50 disabled:cursor-not-allowed hover:enabled:border-neutral-600 hover:enabled:text-white"
            aria-label="Capture image"
          >
            <Camera className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Open filter picker"
            onClick={() => setShowFilterPicker(true)}
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-900 text-neutral-400 transition hover:border-neutral-600 hover:text-white"
          >
            <LayoutGrid className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 md:flex-row">
        <section className="h-full w-full flex-1 md:w-auto">
          <div className="relative flex h-full w-full overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 shadow-2xl md:rounded-3xl">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover transition-opacity duration-500 ${
                cameraActive ? "opacity-100" : "opacity-40"
              }`}
              style={{
                transform: "scaleX(-1)",
                filter:
                  selectedFilter === "xray"
                    ? "invert(0.9) brightness(1.2) hue-rotate(180deg)"
                    : selectedFilter === "nebula-glow"
                      ? "saturate(1.8) brightness(1.1) contrast(1.15) hue-rotate(200deg) drop-shadow(0 0 12px rgba(120, 90, 255, 0.35))"
                      : "none",
              }}
            />

            {selectedFilter === "cowboy-hat" && (
              <div
                className="pointer-events-none absolute inset-0 bg-center bg-no-repeat"
                style={{
                  backgroundImage: "url(/filters/Cowboy.png)",
                  backgroundSize: "30% auto",
                  backgroundPosition: "center 18%",
                }}
              />
            )}

            {selectedFilter === "space-helmet" && (
              <div
                className="pointer-events-none absolute inset-0 bg-center bg-no-repeat"
                style={{
                  backgroundImage: "url(/filters/Space.png)",
                  backgroundSize: "65% auto",
                  backgroundPosition: "center bottom",
                }}
              />
            )}

            {selectedFilter === "combo-style" && (
              <div
                className="pointer-events-none absolute inset-0 bg-center bg-no-repeat"
                style={{
                  backgroundImage: "url(/filters/Space_cowboy.png)",
                  backgroundSize: "100% auto",
                  backgroundPosition: "center 70%",
                }}
              />
            )}

            {selectedFilter === "space-pibble" && (
              <div
                className="pointer-events-none absolute inset-0 bg-center bg-no-repeat"
                style={{
                  backgroundImage: Array(5)
                    .fill("url(/filters/spacepib.png)")
                    .join(", "),
                  backgroundSize: "35% auto, 28% auto, 22% auto, 18% auto, 14% auto",
                  backgroundPosition:
                    "15% 12%, 85% 18%, 50% 88%, 8% 75%, 92% 65%",
                }}
              />
            )}

            {selectedFilter === "cosmic-horizon" && (
              <>
                <div
                  className="pointer-events-none absolute inset-0 bg-cover bg-center"
                  style={{
                    backgroundImage: "url(/spaceBackground/dwb2_1doq_190515.png)",
                  }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/5 to-black/65" />
              </>
            )}

            {capturedImageData && (
              <div
                className="pointer-events-none absolute inset-0 bg-cover bg-center"
                style={{
                  backgroundImage: `url(${capturedImageData})`,
                  transform: "scaleX(-1)",
                }}
              />
            )}

            {capturedImageData && (
              <button
                type="button"
                onClick={resetCapturedFrame}
                className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-red-500 bg-red-600/90 text-white transition hover:border-red-300 hover:bg-red-500"
                aria-label="Back to live camera"
              >
                <CircleDot className="h-4 w-4" />
              </button>
            )}

            {(error || isInitializing) && (
              <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/90">
                <p className="text-sm text-neutral-300">Camera loading...</p>
              </div>
            )}
          </div>
        </section>

        <section className="h-full w-full flex-1 md:w-auto">
          <div className="flex h-full w-full flex-col gap-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-2xl md:rounded-3xl md:p-6">
            <div className="flex flex-col items-start justify-between gap-2 md:flex-row md:items-center">
              <h2 className="text-xl font-bold text-neutral-300 md:text-2xl">Analysis</h2>
              <div className="inline-flex rounded-full border border-neutral-800 bg-neutral-950 p-1 text-xs md:text-sm">
                {[
                  { key: "insights", label: "Insights" },
                  { key: "cosmic-pal", label: "Cosmic Pal" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handlePanelSwitch(key as typeof panelView)}
                    className={`rounded-full px-4 py-1.5 font-medium transition ${
                      panelView === key
                        ? "bg-neutral-100 text-neutral-900"
                        : "text-neutral-400 hover:text-neutral-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
              {panelView === "insights" ? (
                <>
                  {!insights ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-4">
                      <p className="text-sm leading-6 text-neutral-400">
                        Capture an image to get AI-powered insights about what the camera sees.
                      </p>
                      <button
                        type="button"
                        onClick={generateInsights}
                        disabled={!cameraActive || insightsLoading}
                        className="rounded-full bg-neutral-100 px-6 py-2 text-sm font-semibold text-neutral-900 transition disabled:opacity-50 disabled:cursor-not-allowed hover:enabled:bg-white"
                      >
                        {insightsLoading ? (
                          <span className="flex items-center gap-2">
                            <Loader className="h-4 w-4 animate-spin" />
                            Analyzing...
                          </span>
                        ) : (
                          "Capture for Insights"
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {insights.thoughts && (
                        <section className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-5">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Summary</h3>
                            <button
                              type="button"
                              onClick={readInsightsAloud}
                              disabled={audioLoading}
                              className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-300 transition hover:enabled:bg-neutral-800 disabled:opacity-50"
                              aria-label="Read insights aloud"
                            >
                              <Volume2 className="h-4 w-4" />
                              {audioLoading ? "Reading..." : "Read"}
                            </button>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-neutral-200">{insights.thoughts}</p>
                        </section>
                      )}

                      {insights.sceneElements && insights.sceneElements.length > 0 && (
                        <section className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-5">
                          <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Scene Elements</h3>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {insights.sceneElements.map((element, i) => (
                              <span
                                key={i}
                                className="rounded-full border border-neutral-700 px-3 py-1 text-xs text-neutral-300"
                              >
                                {element}
                              </span>
                            ))}
                          </div>
                        </section>
                      )}

                      {insights.suggestions.length > 0 && (
                        <section className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-5">
                          <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Suggestions</h3>
                          <ol className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-200 list-decimal list-inside">
                            {insights.suggestions.map((sug, i) => (
                              <li key={i}>{sug}</li>
                            ))}
                          </ol>
                        </section>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div
                  className={`flex flex-1 flex-col gap-6 ${
                    hasExpressionResult ? "items-stretch" : "items-center justify-center"
                  }`}
                >
                  {!hasExpressionResult && (
                    <div className="text-center">
                      <p className="mb-4 text-sm leading-6 text-neutral-400">
                        Cosmic Pal reads your facial expressions to find a pal that fits your vibe.
                      </p>
                      <button
                        type="button"
                        onClick={detectFacialExpression}
                        disabled={!cameraActive || expressionLoading}
                        className="rounded-full bg-neutral-100 px-6 py-2 text-sm font-semibold text-neutral-900 transition disabled:cursor-not-allowed disabled:opacity-50 hover:enabled:bg-white"
                      >
                        {expressionLoading ? (
                          <span className="flex items-center gap-2">
                            <Loader className="h-4 w-4 animate-spin" />
                            Reading Expression...
                          </span>
                        ) : (
                          "Read My Expression"
                        )}
                      </button>
                    </div>
                  )}

                  {hasExpressionResult && (
                    <div className="relative flex-1 overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900">
                      {facialExpressionVisual?.image ? (
                        <Image
                          src={facialExpressionVisual.image}
                          alt={facialExpression ?? "Expression"}
                          fill
                          className="object-cover"
                          sizes="100vw"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-neutral-800 via-neutral-900 to-black" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                      <div className="absolute inset-0 flex flex-col justify-end gap-3 p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-300">Current Expression</p>
                            <p className="mt-2 text-3xl font-semibold text-white">
                              {facialExpression}
                            </p>
                          </div>
                          {generatedDescription && (
                            <button
                              type="button"
                              onClick={() => speakExpressionDescription(facialExpression || "", generatedDescription)}
                              disabled={descriptionAudioLoading}
                              className="flex items-center gap-1 rounded px-3 py-2 text-xs font-medium text-neutral-300 transition hover:enabled:bg-neutral-800 disabled:opacity-50"
                              aria-label="Speak expression description"
                            >
                              {descriptionAudioLoading ? (
                                <Loader className="h-4 w-4 animate-spin" />
                              ) : (
                                <Volume2 className="h-4 w-4" />
                              )}
                              {descriptionAudioLoading ? "Speaking..." : "Speak"}
                            </button>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed text-neutral-200">
                          {generatedDescription ?? facialExpressionVisual?.description ?? "Expression detected. Try another pose to explore more reactions."}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>

      {showFilterPicker && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black">
          <button
            type="button"
            onClick={() => setShowFilterPicker(false)}
            aria-label="Close filter picker"
            className="absolute right-6 top-6 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-neutral-300 transition hover:bg-black/70 hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>

          <div className="flex-1 grid grid-cols-3 gap-0 overflow-hidden">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setSelectedFilter(option.id);
                  setShowFilterPicker(false);
                }}
                className="group relative overflow-hidden bg-black transition"
              >
                <div className="absolute inset-0">
                  {option.useSpaceBackground ? (
                    <div className="relative flex h-full w-full">
                      {cameraActive ? (
                        <CameraPreview
                          stream={streamRef.current}
                          className={option.className}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-600">
                          Camera inactive
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-0 bg-[url('/spaceBackground/dwb2_1doq_190515.png')] bg-cover bg-center" />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/5 to-black/65" />
                    </div>
                  ) : option.imageSrc ? (
                    <div className="relative flex h-full w-full">
                      {cameraActive ? (
                        <CameraPreview
                          stream={streamRef.current}
                          className={option.className}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-600">
                          Camera inactive
                        </div>
                      )}
                      <div
                        className={`pointer-events-none absolute inset-0 bg-center bg-no-repeat ${
                          option.overlayClassName ?? "bg-cover"
                        }`}
                        style={{
                          backgroundImage: option.overlayCopies
                            ? Array(option.overlayCopies)
                                .fill(`url(${option.imageSrc})`)
                                .join(", ")
                            : `url(${option.imageSrc})`,
                        }}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/5 to-black/60" />
                    </div>
                  ) : cameraActive ? (
                    <CameraPreview
                      stream={streamRef.current}
                      className={option.className}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-neutral-600">
                      Camera inactive
                    </div>
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6">
                  <span className="text-base font-semibold text-white drop-shadow-lg">{option.label}</span>
                </div>
                <div className="pointer-events-none absolute inset-[6px] border border-transparent transition-all duration-200 group-hover:inset-0 group-hover:border-neutral-200/60" />
              </button>
            ))}
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {toastMessage && (
        <div className="fixed bottom-6 left-6 right-6 z-40 flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm text-neutral-200 shadow-lg">
          <Loader className="h-4 w-4 animate-spin" />
          {toastMessage}
        </div>
      )}

      {showGeminiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="relative max-h-96 w-96 overflow-y-auto rounded-2xl border border-neutral-700 bg-neutral-900 p-8 shadow-2xl">
            <div className="space-y-2 text-center">
              {Array.from({ length: 100 }).map((_, i) => (
                <p key={i} className="text-lg font-semibold text-neutral-100">
                  Thank you Gemini
                </p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowGeminiModal(false)}
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {showMobileWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="relative w-80 rounded-2xl border border-neutral-700 bg-neutral-900 p-8 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowMobileWarning(false)}
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="space-y-4 text-center">
              <h3 className="text-xl font-bold text-white">Limited Mobile Experience</h3>
              <p className="text-sm text-neutral-300">
                AI features like insights and facial expression detection are only available on desktop. You can still use all filters on mobile!
              </p>
              <p className="text-xs text-neutral-400">
                For the full experience, visit this app on a desktop or tablet.
              </p>
              <button
                type="button"
                onClick={() => setShowMobileWarning(false)}
                className="w-full rounded-lg bg-neutral-100 px-4 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-white"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
