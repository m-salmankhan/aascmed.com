import {FaIcons, IconStyles} from "../font-awesome";
import {stylesScreenReaderText} from "../../styles/accessibility";
import React, {useState} from "react";
import Color from "color";
import {css} from "@emotion/react";
import {colours} from "../../styles/theme";
import { useSiteMetadata } from "../../hooks/useSiteMetadata";

enum SocialNetworks {
    facebook = 'facebook',
    twitter = 'twitter',
    whatsapp = 'whatsapp',
    reddit = 'reddit',
    pinterest = 'pinterest',
}

const desaturated = Color(colours.brandPrimary).desaturate(1).toString();

interface SocialButtonProps {
    network: SocialNetworks
    url: string
    title: string
}

const stylesShareSingleButton = css({
    margin: "0 0.1rem",

    "&:first-child": {
      marginLeft: "0.5rem",
    },

    svg: {
        width: "1.2rem",
        height: "1.2rem",
        verticalAlign: "middle",
        fill: desaturated,
    },

    "&:hover, &:focus, &:active": {
    outline: "none",
    border: "none",
    svg: {
        background: colours.infoBlue,
        fill: colours.infoYellow,
        border: `1px solid {$info-blue}`,
        borderRadius: "3px",
    },
}

});

interface SocialButtonProps {
    network: SocialNetworks,
    url: string,
    title: string
}
const SocialButton = ({network, url, title}: SocialButtonProps) => {
    switch(network) {
        case SocialNetworks.facebook:
            return(
                <a title="Facebook" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.facebook.com/sharer/sharer.php?u=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-facebook" />
                    <span css={stylesScreenReaderText}>Facebook</span>
                </a>
            );
        case SocialNetworks.twitter:
            return(
                <a title="Twitter" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://twitter.com/intent/tweet/?text=${ encodeURIComponent(`Take a look at ${title} on Allergy, Asthma and Sinus Centers ${url}`)}` }>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-twitter" />
                    <span css={stylesScreenReaderText}>Twitter</span>
                </a>
            );
        case SocialNetworks.whatsapp:
            return(
                <a title="Whatsapp" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://wa.me/?text=${ encodeURIComponent(`Take a look at ${title} on Allergy, Asthma and Sinus Centers ${url}`)}` }>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-whatsapp" />
                    <span css={stylesScreenReaderText}>Whatsapp</span>
                </a>
            );
        case SocialNetworks.reddit:
            return(
                <a title="Reddit" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.reddit.com/submit/?url=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-reddit" />
                    <span css={stylesScreenReaderText}>Reddit</span>
                </a>
            );
        case SocialNetworks.pinterest:
            return(
                <a title="Pinterest" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.pinterest.com/pin/create/button/?url=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-pinterest" />
                    <span css={stylesScreenReaderText}>Facebook</span>
                </a>
            );

    }
}

const stylesShareButtons = css({
    color: desaturated,
    fontWeight: "bold",
    input: {display: "block", width: "100%", maxWidth: "30rem", marginTop: "0.5rem", font: "inherit"},
    "[role=status]:not(:empty)": {marginInlineStart: "0.5rem", fontWeight: "normal"},
});

const stylesShareAction = css({
    background: "none",
    border: 0,
    cursor: "pointer",
    minWidth: "1.5rem",
    minHeight: "1.5rem",
    padding: 0,
    "&:focus-visible": {
        outline: `2px solid ${colours.infoBlue}`,
        outlineOffset: "2px",
    },
});

interface ShareToSocialsProps {
    className?: string
    pageTitle: string
    path: string,
}
export const ShareButtons = ({pageTitle, path, className}: ShareToSocialsProps): React.ReactElement => {
    const { url: baseURL } = useSiteMetadata();
    const url = baseURL + path;
    const [copyStatus, setCopyStatus] = useState<"copied" | "manual" | null>(null);

    async function copyPageLink() {
        try {
            await navigator.clipboard.writeText(url);
            setCopyStatus("copied");
        } catch {
            setCopyStatus("manual");
        }
    }

    async function sharePage() {
        setCopyStatus(null);
        if (navigator.share) {
            try {
                await navigator.share({title: pageTitle, url});
                return;
            } catch (error) {
                if (error instanceof DOMException && error.name === "AbortError") return;
            }
        }
        await copyPageLink();
    }

    return (
        <aside className={className} css={stylesShareButtons}>
            Share on:
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.whatsapp} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.facebook} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.twitter} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.reddit} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.pinterest} />
            <button type="button" title="More sharing options" aria-label="More sharing options"
                css={[stylesShareSingleButton, stylesShareAction]} onClick={sharePage}>
                <FaIcons iconStyle={IconStyles.SOLID} icon="share-from-square" />
            </button>
            <button type="button" title="Copy page link" aria-label="Copy page link"
                css={[stylesShareSingleButton, stylesShareAction]} onClick={copyPageLink}>
                <FaIcons iconStyle={IconStyles.REGULAR} icon="copy" />
            </button>
            <span role="status">
                {copyStatus === "copied" && "Link copied."}
                {copyStatus === "manual" && "Select and copy the page link below."}
            </span>
            {copyStatus === "manual" && (
                <input aria-label="Page link" value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
            )}
        </aside>
    );
}

