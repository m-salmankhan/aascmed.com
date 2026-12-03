// Renders Strapi blocks and dynamic zones with shared headings, controls and prepared images.
import React from "react";
import { css } from "@emotion/react";
import { BlocksRenderer, type BlocksContent } from "@strapi/blocks-react-renderer";
import { Image } from "../media/image";
import type { MediaDescriptor } from "../../content/models";
import { DynamicHeading } from "../headings";
import { ContactBanner, ButtonList } from "../posts/shortcode-components";
import { StrapiFAQ } from "./faq";

const stylesRichText = css({
    "& > ul": {
        paddingInlineStart: "1.125em",
    },
});

/** Image block fields owned by Strapi's renderer package. */
type CmsInlineImage = Extract<BlocksContent[number], { type: 'image' }>['image'];
/** Optional Astro-generated attributes added at the server content boundary. */
type PreparedInlineImage = CmsInlineImage & {
    responsive?: Pick<MediaDescriptor, 'srcSet' | 'sizes' | 'formats'>;
};

/** Render an embedded image using its prepared responsive attributes when supplied.
 * @param props Strapi image fields plus optional native Astro source candidates.
 * @returns The shared responsive image, or the existing plain image for Gatsby data.
 */
function InlineImageBlock({ image }: { image: PreparedInlineImage }): React.ReactElement {
    if (!image.responsive) {
        return <img src={image.url} alt={image.alternativeText || undefined} />;
    }
    return <Image css={{ maxWidth: "100%", height: "auto" }} image={{
        src: image.url,
        alt: image.alternativeText || '',
        width: image.width,
        height: image.height,
        ...image.responsive,
    }} />;
}

// Helper to convert text to URL-friendly slug
function slugify(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/--+/g, '-')
        .trim();
}

// Sanitize Strapi Blocks content to handle malformed data
const sanitizeBlocksContent = (content: any[]): BlocksContent => {
    return content
        .filter(block => {
            // Filter out empty paragraphs
            if (block.type === 'paragraph' && block.children?.length === 1 && block.children[0]?.text === '') {
                return false;
            }
            return true;
        })
        .map(block => {
            // Ensure children array exists
            if (!block.children) {
                block.children = [];
            }
            
            // For list items without proper children, filter them out or fix them
            if (block.type === 'list' && Array.isArray(block.children)) {
                block.children = block.children.filter((child: any) => {
                    return child.children && Array.isArray(child.children) && child.children.length > 0;
                });
            }
            
            return block;
        })
        .filter(block => {
            if (block.type === 'list' && (!block.children || block.children.length === 0)) {
                return false;
            }
            return true;
        }) as BlocksContent;
}

interface StrapiBlocksRendererProps {
    content: BlocksContent | readonly any[] | any[] | undefined | null;
    className?: string;
}

// Extract text from raw Strapi block children (before React rendering)
function getTextFromBlockChildren(children: any[]): string {
    if (!children || !Array.isArray(children)) return '';
    return children.map(child => {
        if (child.text) return child.text;
        if (child.children) return getTextFromBlockChildren(child.children);
        return '';
    }).join('');
}

// Build a map of heading texts to IDs from raw content
function buildHeadingIdMap(content: any[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const block of content) {
        if (block.type === 'heading' && block.children) {
            const text = getTextFromBlockChildren(block.children);
            if (text) {
                map.set(text, slugify(text));
            }
        }
    }
    return map;
}

/**
 * A wrapper around Strapi's BlocksRenderer that sanitizes malformed content
 * (empty paragraphs, list items without children, etc.)
 */
export const StrapiBlocksRenderer = ({ content, className }: StrapiBlocksRendererProps): React.ReactElement | null => {
    if (!content || !Array.isArray(content) || content.length === 0) {
        return null;
    }

    // Create a mutable copy of the content
    const mutableContent = [...content] as any[];
    const sanitizedContent = sanitizeBlocksContent(mutableContent);
    
    if (sanitizedContent.length === 0) {
        return null;
    }

    // Build heading ID map from raw content
    const headingIdMap = buildHeadingIdMap(mutableContent);
    
    // Track heading index for matching
    let headingIndex = 0;
    const headingTexts = Array.from(headingIdMap.keys());

    // Custom block renderers with heading IDs for table of contents
    const blocks = {
        image: InlineImageBlock,
        heading: ({ children, level }: { children?: React.ReactNode; level: 1 | 2 | 3 | 4 | 5 | 6 }) => {
            const text = headingTexts[headingIndex] || '';
            const id = headingIdMap.get(text) || '';
            headingIndex++;
            return <DynamicHeading level={level} id={id}>{children}</DynamicHeading>;
        },
    };

    return (
        <div className={className} css={stylesRichText}>
            <BlocksRenderer content={sanitizedContent} blocks={blocks} />
        </div>
    );
}

interface StrapiDynamicZoneRendererProps {
    content: any[] | undefined | null;
    className?: string;
}

/**
 * Renders Strapi dynamic zone content including rich text, FAQ, and contact CTA components.
 */
export const StrapiDynamicZoneRenderer = ({ content, className }: StrapiDynamicZoneRendererProps): React.ReactElement | null => {
    if (!content || !Array.isArray(content)) return null;

    return (
        <div className={className}>
            {content.map((component, index) => {
                // Get component type - handle both raw Strapi data (__component) and Gatsby transformed data (strapi_component)
                const componentType = component.__component || component.strapi_component;
                
                // Handle rich text component
                if (componentType === 'generic.rich-text' && component.text) {
                    return (
                        <StrapiBlocksRenderer key={index} content={component.text} />
                    );
                }
                
                // Handle contact booking CTA component
                if (componentType === 'generic.contact-booking-cta') {
                    return <ContactBanner key={index} />;
                }
                
                // Handle FAQ/Contact/Book Buttons component
                if (componentType === 'generic.faq-contact-book-buttons') {
                    return <ButtonList key={index} />;
                }
                
                // Handle FAQ component
                if (componentType === 'generic.faq' && component.questions) {
                    return <StrapiFAQ key={index} questions={component.questions} />;
                }

                return null;
            })}
        </div>
    );
}

export default StrapiBlocksRenderer;
