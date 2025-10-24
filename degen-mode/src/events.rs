multiversx_sc::imports!();
multiversx_sc::derive_imports!();

#[derive(TypeAbi, TopEncode)]
pub struct TokenEvent<M: ManagedTypeApi> {
    pub egld_amount: BigUint<M>, // total egld amount accumulated
    pub sold_amount: BigUint<M>, // total token amount sold
    pub timestamp: u64,          // transaction timestamp
    pub fee: BigUint<M>,         // swap fee
    pub amount_min: BigUint<M>,  // minimum requested amount
}

#[multiversx_sc::module]
pub trait EventsModule {
    #[event("degenTokenCreateEvent")]
    fn degen_token_create_event(self, #[indexed] token_identifier: &TokenIdentifier);

    #[event("buyTokenEvent")]
    fn buy_token_event(
        self,
        #[indexed] buyer: &ManagedAddress,             // buyer
        #[indexed] egld_value: &BigUint,               // egld swaped value
        #[indexed] token_swap_amount: &BigUint,        // token amount received
        #[indexed] token_identifier: &TokenIdentifier, // token bought identifier
        buy_token_event: TokenEvent<Self::Api>,
    );

    #[event("sellTokenEvent")]
    fn sell_token_event(
        self,
        #[indexed] seller: &ManagedAddress,            // seller
        #[indexed] token_value: &BigUint,              // token swaped value
        #[indexed] egld_swap_amount: &BigUint,         // egld amount received
        #[indexed] total_identifier: &TokenIdentifier, // token bought identifier
        sell_token_event: TokenEvent<Self::Api>,
    );

    #[event("thresholdReached")]
    fn threshold_reached_event(&self, #[indexed] token_id: TokenIdentifier);

    #[event("createLiquidityPool")]
    fn create_liquidity_pool_event(
        &self,
        #[indexed] caller: &ManagedAddress,     // indexed
        #[indexed] token_id: TokenIdentifier,   // indexed
        #[indexed] lp_address: &ManagedAddress, // indexed
        current_epoch: u64,
    );

    #[event("enableSwaps")]
    fn enable_swaps_event(
        &self,
        #[indexed] caller: &ManagedAddress, // indexed
        current_timestamp: u64,
    );
}
