import { ClassNames, css } from "@emotion/react";
import { colours, fontWeightHeadings, mobileTitleSize } from "../../styles/theme";
import React, { ReactNode } from "react";
import { breakpointStrings, mediaBreakpoints } from "../../styles/breakpoints";
import { cols, gridContainer } from "../../styles/grid";

const stylesHeadings = css({
    fontWeight: fontWeightHeadings,
    lineHeight: "1.2",
    margin: "1em 0 0.5em",
    color: colours.brandPrimary,
});

export const stylesBigH1 = css(stylesHeadings, {
    fontSize: mobileTitleSize,
    [breakpointStrings.sm]: { fontSize: "2.5rem" },
});

export const stylesH1 = css(stylesHeadings, {
    fontSize: "1.625rem",
    [breakpointStrings.sm]: { fontSize: "2rem" },
});

export const stylesH2 = css(stylesHeadings, {
    fontSize: "1.5rem",
});

export const stylesH3 = css(stylesHeadings, {
    fontSize: "1.25rem",
});

export const stylesH4 = css(stylesHeadings, {
    fontSize: "1.1rem",
});

export const stylesH5 = css(stylesHeadings, {
    fontSize: "1rem",
});

export const stylesH6 = css(stylesHeadings, {
    fontSize: "1rem",
    fontWeight: "bold",
});

interface HeadingProps {
    className?: string,
    children: any
}

export const H1 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h1 css={stylesH1} {...props}>{children}</h1>
}
export const H2 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h2 css={stylesH2} {...props}>{children}</h2>
}
export const H3 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h3 css={stylesH3} {...props}>{children}</h3>
}
export const H4 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h4 css={stylesH4} {...props}>{children}</h4>
}
export const H5 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h5 css={stylesH5} {...props}>{children}</h5>
}
export const H6 = ({ children, ...props }: HeadingProps): React.ReactElement => {
    return <h6 css={stylesH6} {...props}>{children}</h6>
}

interface DynamicHeadingProps {
    className?: string
    children: ReactNode
    level: 1 | 2 | 3 | 4 | 5 | 6
    id?: string
}
export const DynamicHeading = (props: DynamicHeadingProps) => {
    switch (props.level) {
        case 1:
            return <h1 id={props.id} className={props.className} css={stylesH1}>{props.children}</h1>
        case 2:
            return <h2 id={props.id} className={props.className} css={stylesH2}>{props.children}</h2>
        case 3:
            return <h3 id={props.id} className={props.className} css={stylesH3}>{props.children}</h3>
        case 4:
            return <h4 id={props.id} className={props.className} css={stylesH4}>{props.children}</h4>
        case 5:
            return <h5 id={props.id} className={props.className} css={stylesH5}>{props.children}</h5>
        case 6:
            return <h6 id={props.id} className={props.className} css={stylesH6}>{props.children}</h6>
    }
}

const stylesSectionHeading = css(
    cols(12),
    cols(8, mediaBreakpoints.md),
    {
        "h1, h2, h3, h4, h5, h6": css(
            cols(12),
            cols(9, mediaBreakpoints.lg),
            {
                "@media screen": {
                    padding: 0
                }
            }
        )
    }

);

interface SectionHeadingProps {
    className?: string
    heading: ReactNode
    bodyContent?: ReactNode
    media?: ReactNode
}

const stylesSectionHeaderRow = css(
    gridContainer(),
    { alignItems: "flex-start" },
);

const stylesMediaColumn = css(
    cols(12),
    cols(4, mediaBreakpoints.md),
);

export const SectionHeader = (props: SectionHeadingProps) => {
    if (!props.media) {
        return (
            <div className={props.className} css={stylesSectionHeading}>
                {props.heading}
                {props.bodyContent}
            </div>
        );
    }

    return (
        <div className={props.className} css={stylesSectionHeaderRow}>
            <div css={stylesSectionHeading}>
                {props.heading}
                {props.bodyContent}
            </div>
            <div css={stylesMediaColumn}>
                {props.media}
            </div>
        </div>
    );
}