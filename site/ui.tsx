import { renderToStaticMarkup as html } from 'react-dom/server'
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  Cat,
  ChevronRight,
  Hand,
  MessageCircleMore,
  Palette,
  Pencil,
  RotateCcw,
  Square,
  Sunset,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { Sidebar, SidebarHeader, SidebarContent, SidebarFooter } from '@/components/ui/sidebar'
import { Textarea } from '@/components/ui/textarea'
import { Message, MessageGroup } from '@/components/ui/message'

function Tools() {
  return (
    <div className="page-tools portfolio-ui">
      <Button
        type="button"
        variant="outline"
        id="ask-niko"
        aria-expanded="false"
        aria-label="Ask about Niko"
      >
        <MessageCircleMore aria-hidden="true" className="size-5" />
        <span>Ask</span>
      </Button>
    </div>
  )
}

function EditLink() {
  return (
    <Button asChild>
      <a href="/edit" id="owner-edit" aria-label="Edit this page" title="Edit this page">
        <Pencil aria-hidden="true" />
        <span>Edit</span>
      </a>
    </Button>
  )
}

function Greeting() {
  return (
    <Bubble
      variant="outline"
      role="region"
      className="speech"
      id="greeting"
      aria-label="On the hill"
      hidden
    >
      <BubbleContent asChild>
        <button type="button" className="speak">
          <span className="line" aria-live="polite" aria-atomic="true" />
          <span className="hint">
            <span />
            <ChevronRight aria-hidden="true" size={14} />
          </span>
        </button>
      </BubbleContent>
      <BubbleContent asChild>
        <a className="story-link" target="_blank" rel="noopener noreferrer" hidden>
          <span className="line" aria-live="polite" aria-atomic="true" />
          <span className="hint">
            <span />
            <ArrowUpRight aria-hidden="true" size={14} />
          </span>
        </a>
      </BubbleContent>
      <Button
        type="button"
        className="dismiss"
        variant="ghost"
        size="icon-sm"
        aria-label="Close message"
      >
        <X aria-hidden="true" />
      </Button>
      <svg className="tail" viewBox="0 0 32 24" aria-hidden="true">
        <path d="M2 0 H31 Q24 15 2 22 Q12 11 2 0Z" />
      </svg>
    </Bubble>
  )
}

const ideas = [
  [BriefcaseBusiness, 'Where has Niko worked?'],
  [Cat, 'Who are the cats?', 'hill'],
  [BookOpen, 'What is Little Guy Studio?', 'page'],
  [Sunset, 'Make it sunset', 'hill'],
  [Palette, 'Try a lavender sky', 'page'],
  [Hand, 'Roll a ball to Boh Boh', 'hill'],
  [Type, 'Use serif type', 'page'],
] as const

function Chat() {
  return (
    <div className="portfolio-ui">
      <Sidebar id="visitor-chat" aria-labelledby="guide-name" hidden>
        <SidebarHeader className="ask-head flex-row items-center gap-2.5 px-4 py-3">
          <img src="/bloom.svg" alt="" loading="lazy" width="24" height="24" />
          <h2 id="guide-name" className="text-base font-semibold">
            Ask about Niko
          </h2>
          <Button className="ask-clear ml-auto" size="icon" variant="ghost" aria-label="Clear conversation" hidden>
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button className="ask-close" size="icon" variant="ghost" aria-label="Close chat">
            <ArrowLeft aria-hidden="true" />
            <span>Back</span>
            <X aria-hidden="true" />
          </Button>
        </SidebarHeader>
        <SidebarContent
          className="ask-scroll gap-0 px-4 py-4"
          tabIndex={0}
          role="region"
          aria-label="Chat messages"
        >
          <div className="ideas my-auto shrink-0">
            <div className="portraits flex justify-center items-center" aria-hidden="true">
              {['BohBoh', 'Fashion', 'Yuzu'].map((name) => (
                <img
                  key={name}
                  src={'/cast/' + name + '.webp'}
                  alt=""
                  loading="lazy"
                  width="56"
                  height="56"
                />
              ))}
            </div>
            <h3>Where should we start?</h3>
            <p>Ask about Niko’s work, side projects or life outside tech. You can also try a temporary change to this page.</p>
            <div className="flex flex-col gap-2">
              {ideas.map(([Icon, text, scene]) => (
                <Button
                  key={text}
                  data-scene={scene}
                  variant="outline"
                  className="justify-start gap-2.5 rounded-xl"
                >
                  <Icon aria-hidden="true" />
                  {text}
                  <ArrowUpLeft aria-hidden="true" className="ml-auto" />
                </Button>
              ))}
            </div>
          </div>
          <MessageGroup
            className="conversation shrink-0 gap-3"
            role="log"
            aria-relevant="additions"
            aria-label="Conversation"
          />
          <div className="follow-ups shrink-0" role="group" aria-label="Follow-up questions" hidden />
          <div role="status" className="ask-status text-sm text-muted-foreground" />
        </SidebarContent>
        <SidebarFooter className="ask-footer relative shrink-0 gap-2 px-4 pb-3 pt-2">
          <Button
            className="latest rounded-full"
            variant="outline"
            size="icon"
            aria-label="Jump to latest"
            hidden
          >
            <ArrowDown aria-hidden="true" />
          </Button>
          <div className="visit-actions flex items-center justify-between" hidden>
            <Button variant="ghost" size="sm">
              <Undo2 />
              Undo
            </Button>
            <Button variant="secondary" size="sm" className="view-page">
              View changes
            </Button>
            <Button variant="ghost" size="sm">
              <RotateCcw />
              Reset page
            </Button>
          </div>
          <form className="relative">
            <Textarea
              aria-label="Your question or change"
              rows={1}
              placeholder="Ask about Niko…"
              aria-describedby="guide-privacy"
              autoComplete="off"
              maxLength={260}
              required
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Send question"
              className="absolute bottom-2 right-2 rounded-full"
              disabled
            >
              <ArrowUp className="size-5" aria-hidden="true" />
              <Square className="size-3 fill-current" aria-hidden="true" />
            </Button>
          </form>
          <small className="text-xs text-muted-foreground" id="guide-privacy">
            Questions may go to an AI provider. Leave out private details.
          </small>
        </SidebarFooter>
      </Sidebar>
    </div>
  )
}

function Entry({ question = false }) {
  const align = question ? 'end' : 'start'
  return (
    <Message className={question ? 'question' : 'guide'} align={align}>
      <Bubble variant={question ? 'default' : 'secondary'} align={align} className="max-w-[92%]">
        <BubbleContent className="leading-snug">
          <span className="sr">{question ? 'You' : 'Guide'}</span>
          <p />
          {!question && (
            <a
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2"
              hidden
            >
              <span />
              <ArrowUpRight aria-hidden="true" size={14} />
            </a>
          )}
        </BubbleContent>
      </Bubble>
    </Message>
  )
}

export const templates = {
  tools: html(<Tools />),
  'edit-link': html(<EditLink />),
  greeting: html(<Greeting />),
  chat: html(<Chat />),
  question: html(<Entry question />),
  guide: html(<Entry />),
}
